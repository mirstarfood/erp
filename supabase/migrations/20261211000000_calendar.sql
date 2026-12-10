-- MirstarFood ERP: 캘린더 (일정관리, 업무공유), 알림, 푸시 구독

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- 1) 일정과 업무 ----------------------------------------------------------
-- kind 'event' = 내 일정, 'task' = 다른 사람에게 전달한 업무
create table public.events (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind text not null default 'event' check (kind in ('event','task')),
  title text not null check (length(trim(title)) between 1 and 200),
  memo text not null default '' check (length(memo) <= 4000),
  all_day boolean not null default true,
  start_at timestamptz not null,
  end_at timestamptz not null,
  color text not null default 'blue' check (color in ('blue','red','orange','green','violet','gray')),
  shared boolean not null default false,          -- 전체 공개 (모든 사용자 달력에 보임)
  remind_min int check (remind_min is null or remind_min between 0 and 10080),
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_at >= start_at)
);
create index events_range on public.events (start_at, end_at);
create index events_owner on public.events (owner);

-- 업무를 받는 사람과 진행 상태
create table public.event_to (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'new' check (status in ('new','seen','done')),
  seen_at timestamptz,
  done_at timestamptz,
  primary key (event_id, user_id)
);
create index event_to_user on public.event_to (user_id);

-- 알림 (화면 알림, 푸시)
create table public.notices (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now(),
  read_at timestamptz,
  pushed_at timestamptz
);
create index notices_user on public.notices (user_id, created_at desc);

-- 기기별 푸시 구독
create table public.push_subs (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  base text not null default '/erp/',
  ua text not null default '',
  created_at timestamptz not null default now(),
  last_ok timestamptz
);

-- 서버 전용 설정 (푸시 키). 정책이 없어 로그인한 사용자도 읽을 수 없음
create table public.app_secrets (k text primary key, v text not null);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;

-- 2) 권한 ------------------------------------------------------------------
alter table public.events enable row level security;
alter table public.event_to enable row level security;
alter table public.notices enable row level security;
alter table public.push_subs enable row level security;

create or replace function public.is_event_owner(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.events where id = p_event and owner = auth.uid());
$$;
create or replace function public.is_event_to(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.event_to where event_id = p_event and user_id = auth.uid());
$$;

create policy "events: read" on public.events for select to authenticated
  using (public.is_approved() and (owner = auth.uid() or shared or public.is_event_to(id)));
create policy "events: insert own" on public.events for insert to authenticated
  with check (public.is_approved() and owner = auth.uid());
create policy "events: update own" on public.events for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
create policy "events: delete own" on public.events for delete to authenticated
  using (owner = auth.uid());

create policy "event_to: read" on public.event_to for select to authenticated
  using (public.is_approved() and (user_id = auth.uid() or public.is_event_owner(event_id)));
create policy "event_to: owner adds" on public.event_to for insert to authenticated
  with check (public.is_approved() and public.is_event_owner(event_id) and status = 'new');
create policy "event_to: owner removes" on public.event_to for delete to authenticated
  using (public.is_event_owner(event_id));

create policy "notices: read own" on public.notices for select to authenticated using (user_id = auth.uid());
create policy "notices: mark own" on public.notices for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "push_subs: own" on public.push_subs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_approved());

revoke all on public.events, public.event_to, public.notices, public.push_subs from anon;
grant select, insert, update, delete on public.events to authenticated;
grant select, insert, delete on public.event_to to authenticated;
grant select on public.notices to authenticated;
grant update (read_at) on public.notices to authenticated;
grant select, insert, update, delete on public.push_subs to authenticated;

-- 받은 사람이 확인·완료를 누를 때
create or replace function public.set_task_status(p_event uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('new','seen','done') then raise exception 'invalid status' using errcode = '22023'; end if;
  update public.event_to
     set status = p_status,
         seen_at = case when p_status in ('seen','done') then coalesce(seen_at, now()) else seen_at end,
         done_at = case when p_status = 'done' then now() else null end
   where event_id = p_event and user_id = auth.uid();
  if not found then raise exception 'not a recipient' using errcode = '42501'; end if;
end $$;
revoke execute on function public.set_task_status(uuid, text) from public, anon;
grant execute on function public.set_task_status(uuid, text) to authenticated;

-- 3) 알림 만들기 ------------------------------------------------------------
create or replace function public.ev_when(e public.events) returns text
language sql stable set search_path = '' as $$
  select case when e.all_day then to_char(e.start_at at time zone 'Asia/Seoul', 'FMMM월 FMDD일')
              else to_char(e.start_at at time zone 'Asia/Seoul', 'FMMM월 FMDD일 HH24:MI') end;
$$;

create or replace function public.notify_task_new() returns trigger
language plpgsql security definer set search_path = '' as $$
declare e public.events; who text;
begin
  select * into e from public.events where id = new.event_id;
  if e.owner = new.user_id then return new; end if;
  select name into who from public.profiles where id = e.owner;
  insert into public.notices(user_id, event_id, kind, title, body)
  values (new.user_id, e.id, 'task_new', coalesce(who,'') || '님이 업무를 전달했습니다', e.title || ' · ' || public.ev_when(e));
  return new;
end $$;
create trigger event_to_new after insert on public.event_to for each row execute function public.notify_task_new();

create or replace function public.notify_task_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare e public.events; who text;
begin
  if new.status = old.status or new.status = 'new' then return new; end if;
  select * into e from public.events where id = new.event_id;
  select name into who from public.profiles where id = new.user_id;
  insert into public.notices(user_id, event_id, kind, title, body)
  values (e.owner, e.id, 'task_' || new.status,
          coalesce(who,'') || case when new.status = 'done' then '님이 업무를 완료했습니다' else '님이 업무를 확인했습니다' end,
          e.title);
  return new;
end $$;
create trigger event_to_status after update of status on public.event_to for each row execute function public.notify_task_status();

create or replace function public.events_touch() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who text;
begin
  new.updated_at = now();
  if new.start_at is distinct from old.start_at or new.remind_min is distinct from old.remind_min or new.all_day is distinct from old.all_day then
    new.reminded_at = null;
  end if;
  if new.kind = 'task' and (new.title is distinct from old.title or new.start_at is distinct from old.start_at
      or new.end_at is distinct from old.end_at or new.memo is distinct from old.memo) then
    select name into who from public.profiles where id = new.owner;
    insert into public.notices(user_id, event_id, kind, title, body)
    select t.user_id, new.id, 'task_edit', coalesce(who,'') || '님이 전달한 업무를 바꿨습니다', new.title || ' · ' || public.ev_when(new)
      from public.event_to t where t.event_id = new.id and t.status <> 'done';
  end if;
  return new;
end $$;
create trigger events_touch before update on public.events for each row execute function public.events_touch();

-- 업무가 지워지면 받은 사람에게 알림 (on delete cascade 전에)
create or replace function public.notify_task_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who text;
begin
  if old.kind <> 'task' then return old; end if;
  select name into who from public.profiles where id = old.owner;
  insert into public.notices(user_id, event_id, kind, title, body)
  select t.user_id, null, 'task_del', coalesce(who,'') || '님이 전달한 업무를 취소했습니다', old.title
    from public.event_to t where t.event_id = old.id and t.status <> 'done';
  return old;
end $$;
create trigger events_deleted before delete on public.events for each row execute function public.notify_task_deleted();

-- 4) 미리 알림: 1분마다 확인 -----------------------------------------------
-- 시간 일정은 시작 remind_min분 전, 종일 일정은 그날(0) 또는 하루 전(1440) 오전 8시
create or replace function public.run_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare e public.events; at_time timestamptz;
begin
  for e in select * from public.events
            where remind_min is not null and reminded_at is null
              and start_at > now() - interval '1 day' and start_at < now() + interval '8 days'
  loop
    at_time := case when e.all_day
      then ((date_trunc('day', e.start_at at time zone 'Asia/Seoul') + interval '8 hours') at time zone 'Asia/Seoul') - make_interval(mins => e.remind_min)
      else e.start_at - make_interval(mins => e.remind_min) end;
    if at_time <= now() then
      if at_time > now() - interval '30 minutes' then
        insert into public.notices(user_id, event_id, kind, title, body)
        select u, e.id, 'remind', case when e.kind = 'task' then '업무 알림' else '일정 알림' end, e.title || ' · ' || public.ev_when(e)
          from (select e.owner as u union
                select t.user_id from public.event_to t where t.event_id = e.id and t.status <> 'done') s;
      end if;
      update public.events set reminded_at = now() where id = e.id;
    end if;
  end loop;
end $$;
revoke execute on function public.run_reminders() from public, anon, authenticated;

-- 5) 새 알림이 생기면 푸시 발송 함수 호출 --------------------------------------
create or replace function public.push_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  select v into k from public.app_secrets where app_secrets.k = 'push_key';
  if k is null then return new; end if;
  perform net.http_post(
    url := 'https://djhgrfqsmuszywyhivyc.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-key', k),
    body := jsonb_build_object('id', new.id));
  return new;
end $$;
create trigger notices_push after insert on public.notices for each row execute function public.push_notice();

revoke execute on function public.notify_task_new(), public.notify_task_status(), public.events_touch(),
  public.notify_task_deleted(), public.push_notice() from public, anon, authenticated;

-- 6) 실시간 반영
alter publication supabase_realtime add table public.events, public.event_to, public.notices;

select cron.schedule('erp-reminders', '* * * * *', 'select public.run_reminders()');

-- 7) 기기 등록(같은 기기를 다른 사람이 쓰면 그 사람으로 바뀜), 테스트 알림
create or replace function public.save_push_sub(p_endpoint text, p_p256dh text, p_auth text, p_base text, p_ua text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_approved() then raise exception 'not approved' using errcode = '42501'; end if;
  insert into public.push_subs(endpoint, user_id, p256dh, auth, base, ua)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth, coalesce(nullif(p_base,''),'/erp/'), left(coalesce(p_ua,''),300))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    base = excluded.base, ua = excluded.ua;
end $$;
create or replace function public.send_test_notice() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_approved() then raise exception 'not approved' using errcode = '42501'; end if;
  insert into public.notices(user_id, kind, title, body) values (auth.uid(), 'test', '테스트 알림', '알림이 잘 도착했습니다.');
end $$;
revoke execute on function public.save_push_sub(text,text,text,text,text), public.send_test_notice() from public, anon;
grant execute on function public.save_push_sub(text,text,text,text,text), public.send_test_notice() to authenticated;
-- 푸시 키(app_secrets: vapid_public, vapid_private, push_key)는 저장소에 넣지 않고 데이터베이스에만 넣었습니다.
revoke execute on function public.is_event_owner(uuid), public.is_event_to(uuid), public.ev_when(public.events) from public, anon;
grant execute on function public.is_event_owner(uuid), public.is_event_to(uuid) to authenticated;
