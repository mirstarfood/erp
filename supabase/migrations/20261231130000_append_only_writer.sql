-- 신규 작성 권한: 기존 admin/staff 및 기존 문서/재고/전표는 그대로 보존.
-- 임의 가입으로 staff 권한을 다시 얻는 우회를 막기 위해 앞으로의 가입만 승인 대기.
begin;

-- Fail the whole migration if the existing inventory safety layer is missing.
-- erp_write_lock is optional in some deployed installations; its absence is
-- not treated as evidence of a write lock, and the previous logic is unchanged.
do $$
begin
  if to_regclass('public.erp_ledger_write_gate') is null
    or to_regprocedure('public.erp_commit_inventory(text,jsonb)') is null
    or exists(select 1 from unnest(array['erp_guard_ledger_write','zz_erp_check_ledger_period','zy_erp_check_stock_chronology','erp_check_lot_dates']) name
      where not exists(select 1 from pg_trigger t where t.tgrelid='public.docs'::regclass and t.tgname=name and t.tgenabled in ('O','A'))) then
    raise exception '기존 재고·마감 검증이 누락되어 권한 분리를 중단했습니다.';
  end if;
end $$;

alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin','staff','writer'));
alter table public.profiles alter column role set default 'writer';
alter table public.profiles alter column status set default 'pending';

create or replace function public.erp_is_editor() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles where id=auth.uid() and status='approved' and role in ('admin','staff'));
$$;
create or replace function public.erp_is_append_writer() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles where id=auth.uid() and status='approved' and role='writer');
$$;
revoke all on function public.erp_is_editor(),public.erp_is_append_writer() from public,anon,authenticated;
grant execute on function public.erp_is_editor(),public.erp_is_append_writer() to authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path='' as $$
declare first_user boolean;
begin
  perform pg_advisory_xact_lock(424242);
  select not exists(select 1 from public.profiles) into first_user;
  insert into public.profiles(id,email,name,role,status,approved_at)
  values(new.id,new.email,coalesce(nullif(trim(new.raw_user_meta_data->>'name'),''),split_part(new.email,'@',1)),
    case when first_user then 'admin' else 'writer' end,
    case when first_user then 'approved' else 'pending' end,
    case when first_user then now() else null end);
  return new;
end $$;
revoke all on function public.handle_new_user() from public,anon,authenticated;

create or replace function public.admin_set_user(p_user uuid,p_status text,p_role text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode='42501'; end if;
  if p_user=auth.uid() then raise exception 'cannot change own account' using errcode='42501'; end if;
  if p_status not in ('pending','approved','rejected') or p_role not in ('admin','staff','writer') then
    raise exception 'invalid value' using errcode='22023';
  end if;
  update public.profiles set status=p_status,role=p_role,
    approved_at=case when p_status='approved' then coalesce(approved_at,now()) else approved_at end,
    approved_by=case when p_status='approved' then auth.uid() else approved_by end
    where id=p_user;
end $$;

-- Approved readers still see the same documents. The general update/write
-- surfaces are restricted to existing editors; writers cannot use raw docs
-- API, doc_merge, or old inventory RPC to replace a JSON record.
drop policy "docs: approved insert" on public.docs;
drop policy "docs: approved update" on public.docs;
create policy "docs: editor insert" on public.docs for insert to authenticated with check(public.erp_is_editor());
create policy "docs: editor update" on public.docs for update to authenticated using(public.erp_is_editor()) with check(public.erp_is_editor());
drop policy inventory_requests_own_insert on public.erp_inventory_requests;
create policy inventory_requests_own_insert on public.erp_inventory_requests for insert to authenticated
  with check(owner_id=(select auth.uid()) and public.erp_is_editor());

-- New schedules and notices permitted; existing schedules (even own) cannot
-- be edited/deleted by the writer. Own notification read/device preferences
-- and task acknowledgements are personal workflow, not business-record edits.
drop policy "events: update own" on public.events;
drop policy "events: delete own" on public.events;
create policy "events: editor update own" on public.events for update to authenticated
  using(owner=auth.uid() and public.erp_is_editor()) with check(owner=auth.uid() and public.erp_is_editor());
create policy "events: editor delete own" on public.events for delete to authenticated
  using(owner=auth.uid() and public.erp_is_editor());
drop policy "events: insert own" on public.events;
create policy "events: editor inserts own" on public.events for insert to authenticated
  with check(owner=auth.uid() and public.erp_is_editor());
drop policy "event_to: owner adds" on public.event_to;
create policy "event_to: editor adds" on public.event_to for insert to authenticated
  with check(public.erp_is_editor() and public.is_event_owner(event_id) and status='new');
drop policy "event_to: owner removes" on public.event_to;
create policy "event_to: editor removes" on public.event_to for delete to authenticated
  using(public.is_event_owner(event_id) and public.erp_is_editor());

-- New calendar entry and its initial recipients are a single transaction.
-- An existing event is never mutated; a lost-response retry only confirms it.
create or replace function public.erp_append_event(p_id uuid,p_row jsonb,p_recipients uuid[]) returns uuid
language plpgsql security definer set search_path=pg_catalog as $$
declare prior record; actual uuid[]; requested uuid[]; kind text:=p_row->>'kind';
begin
  if not public.erp_is_append_writer() then raise insufficient_privilege;end if;
  if p_id is null or jsonb_typeof(p_row) is distinct from 'object'
    or p_row-array['kind','title','memo','all_day','start_at','end_at','color','shared','remind_min']::text[] <> '{}'::jsonb
    or coalesce(kind,'') not in ('event','task')
    or coalesce(cardinality(p_recipients),0)>100 then
    raise exception using errcode='22023',message='신규 일정 내용을 확인하세요.';
  end if;
  select coalesce(array_agg(distinct u order by u),'{}'::uuid[]) into requested from unnest(p_recipients) x(u);
  if (kind='event' and cardinality(requested)<>0)
    or (kind='task' and cardinality(requested)=0)
    or exists(select 1 from unnest(requested) x(id) left join public.profiles p on p.id=x.id where p.status is distinct from 'approved') then
    raise exception using errcode='22023',message='받는 사람을 확인하세요.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text,41));
  select * into prior from public.events where id=p_id;
  if found then
    select coalesce(array_agg(user_id order by user_id),'{}'::uuid[]) into actual from public.event_to where event_id=p_id;
    if prior.owner=auth.uid() and prior.kind=kind and prior.title=p_row->>'title' and prior.memo=coalesce(p_row->>'memo','')
      and prior.all_day=(p_row->>'all_day')::boolean and prior.start_at=(p_row->>'start_at')::timestamptz and prior.end_at=(p_row->>'end_at')::timestamptz
      and prior.color=p_row->>'color' and prior.shared=(p_row->>'shared')::boolean
      and prior.remind_min is not distinct from (p_row->>'remind_min')::int and actual=requested then return p_id; end if;
    raise exception using errcode='42501',message='기존 일정은 수정할 수 없습니다.';
  end if;
  insert into public.events(id,owner,kind,title,memo,all_day,start_at,end_at,color,shared,remind_min)
  values(p_id,auth.uid(),kind,p_row->>'title',coalesce(p_row->>'memo',''),(p_row->>'all_day')::boolean,
    (p_row->>'start_at')::timestamptz,(p_row->>'end_at')::timestamptz,p_row->>'color',(p_row->>'shared')::boolean,(p_row->>'remind_min')::int);
  insert into public.event_to(event_id,user_id) select p_id,u from unnest(requested) x(u);
  return p_id;
end $$;
revoke all on function public.erp_append_event(uuid,jsonb,uuid[]) from public,anon,authenticated;
grant execute on function public.erp_append_event(uuid,jsonb,uuid[]) to authenticated;

-- Validates append-only submissions, then invokes the existing transactional
-- inventory implementation. It retains all stock, locked-period, chronology,
-- thaw and write-lock checks. Only an approved writer can use this entry point.
-- Locking docs serializes the cross-document key check with other writers and
-- editors (short, bounded transaction). No existing lot or tx value can be
-- touched, even if it lives in a different document from the submitted patch.
create or replace function public.erp_append_inventory(p_request text,p_patches jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare
  part jsonb; rec record; lot jsonb; item jsonb; peer jsonb; val jsonb;
  v_coll text; v_field text; doc_id text; txk text; qty numeric; price numeric;
  today text:=to_char(clock_timestamp() at time zone 'Asia/Seoul','YYYY-MM-DD');
  actor uuid:=auth.uid(); all_lots jsonb:='{}'; all_tx jsonb:='{}';
  count_rows int:=0;
begin
  if not public.erp_is_append_writer() then raise insufficient_privilege; end if;
  if p_request is null or length(p_request) not between 20 and 80
     or jsonb_typeof(p_patches) is distinct from 'array'
     or jsonb_array_length(p_patches) not between 1 and 300
     or pg_column_size(p_patches)>4000000 then
    raise exception using errcode='22023',message='신규 등록 요청을 확인하세요.';
  end if;
  lock table public.docs in share row exclusive mode;
  -- Match existing idempotent request semantics. Only own previously saved
  -- requests may replay. The old excel path still checks actual importRequest.
  if exists(select 1 from public.erp_inventory_requests where owner_id=actor and request_id=p_request)
     and (p_request not like 'excel-%' or exists (
       select 1 from public.docs d cross join lateral jsonb_each(coalesce(d.data->'tx','{}')) r
       where d.coll='ledger' and r.value->>'importRequest'=p_request)) then
    return jsonb_build_object('saved',true,'replayed',true);
  end if;
  for part in select value from jsonb_array_elements(p_patches) loop
    v_coll:=part->>'coll'; doc_id:=part->>'id';
    if jsonb_typeof(part) is distinct from 'object'
      or part-array['coll','id','patch']::text[]<>'{}'::jsonb
      or coalesce(v_coll,'') not in ('lots','ledger') or coalesce(doc_id,'')='' or length(doc_id)>120 then
      raise exception using errcode='42501',message='신규 입출고·해동 등록만 가능합니다.';
    end if;
    v_field:=case v_coll when 'lots' then 'lots' else 'tx' end;
    if jsonb_typeof(part->'patch') is distinct from 'object'
      or (part->'patch')-v_field<>'{}'::jsonb
      or jsonb_typeof(part->'patch'->v_field) is distinct from 'object' or part->'patch'->v_field='{}'::jsonb then
      raise exception using errcode='42501',message='기존 기록을 수정할 수 없습니다.';
    end if;
    for rec in select key,value from jsonb_each(part->'patch'->v_field) loop
      count_rows:=count_rows+1;
      if count_rows>1200 or rec.key !~ '^[A-Za-z0-9_-]{12,100}$'
        or jsonb_typeof(rec.value) is distinct from 'object'
        or (v_coll='lots' and (all_lots ? rec.key)) or (v_coll='ledger' and (all_tx ? rec.key))
        or exists(select 1 from public.docs d where d.coll=v_coll and (d.data->v_field) ? rec.key)
        or rec.value->>'by' is distinct from actor::text then
        raise exception using errcode='42501',message='기존 기록 수정·취소 또는 작성자 변경은 허용되지 않습니다.';
      end if;
      if v_coll='lots' then all_lots:=all_lots||jsonb_build_object(rec.key,rec.value);
      else all_tx:=all_tx||jsonb_build_object(rec.key,rec.value); end if;
    end loop;
  end loop;
  if all_tx='{}'::jsonb then raise exception using errcode='42501',message='입출고 전표가 필요합니다.'; end if;

  for rec in select key,value from jsonb_each(all_lots) loop
    val:=rec.value;
    if val-array['c','t','n','o','v','b','i','e','m','u','p','it','src','by','at','s','packBox','packKg']::text[]<>'{}'::jsonb
      or coalesce(val->>'c','') not in ('M','P','S','K') or val->>'src' is distinct from '등록'
      or coalesce(val->>'it','')='' or coalesce(val->>'n','')=''
      or not exists(select 1 from jsonb_each(all_tx) r where r.value->>'l'=rec.key and r.value->>'k'='입고') then
      raise exception using errcode='42501',message='등록된 품목의 신규 입고 로트만 작성할 수 있습니다.';
    end if;
    select d.data->'items'->(val->>'it') into item from public.docs d
      where d.coll='items' and (d.data->'items') ? (val->>'it') order by d.id limit 1;
    if item is null or coalesce(item->>'off','false')<>'false' or coalesce(item->>'del','false')<>'false'
      or coalesce(item->>'mergedInto','')<>'' or val->>'c' is distinct from item->>'c'
      or trim(val->>'n') is distinct from trim(item->>'n')
      or val->>'u' is distinct from (case val->>'c' when 'M' then 'kg' else coalesce(nullif(item->>'u',''),case val->>'c' when 'S' then 'kg' else '개' end) end) then
      raise exception using errcode='42501',message='등록된 품목의 이름·단위·구분과 일치해야 합니다.';
    end if;
    if coalesce(jsonb_typeof(val->'p'),'null') not in ('number','null')
       or (val->>'p')::numeric<0 or (val->>'p')::numeric>1000000000 then
      raise exception using errcode='22023',message='단가를 확인하세요.';
    end if;
  end loop;

  for rec in select key,value from jsonb_each(all_tx) loop
    val:=rec.value; txk:=val->>'k'; lot:=all_lots->(val->>'l');
    if lot is null then
      select d.data->'lots'->(val->>'l') into lot from public.docs d
       where d.coll='lots' and (d.data->'lots') ? (val->>'l') order by d.id limit 1;
    end if;
    if val-array['d','to','pr','nt','by','at','l','w','q','k','unitPrice','amount','wx','lk','dir','importHash','importRequest',
                  'parcelNo','parcelProduct','parcelSub','parcelAlias','parcelItemId','parcelOrder']::text[]<>'{}'::jsonb
      or coalesce(txk,'') not in ('입고','출고','이동출고','이동입고') or lot is null
      or coalesce(val->>'w','') not in ('F','R','A')
      or (coalesce(nullif(lot->>'c',''),'M')='M' and val->>'w'='A')
      or jsonb_typeof(val->'q') is distinct from 'number'
      or coalesce(val->>'d','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or val->>'d'>today or val->>'d'<nullif(lot->>'i','') then
      raise exception using errcode='42501',message='신규 입출고·해동의 로트·일자·창고·수량을 확인하세요.';
    end if;
    perform (val->>'d')::date;
    qty:=(val->>'q')::numeric;
    if qty=0 or abs(qty)>1000000000 or round(qty,3)<>qty
      or (coalesce(lot->>'u','kg')='팩' and trunc(qty)<>qty)
      or (txk in ('입고','이동입고')) is distinct from (qty>0)
      or (txk='입고' and val->>'d' is distinct from lot->>'i')
      or (txk='출고' and val->>'d'>nullif(lot->>'e','')) then
      raise exception using errcode='22023',message='입출고 수량·입고일 또는 소비기한을 확인하세요.';
    end if;
    if txk in ('이동출고','이동입고') then
      peer:=all_tx->(val->>'lk');
      if coalesce(nullif(lot->>'c',''),'M')<>'M' or val->>'dir' is distinct from 'FR'
        or peer is null or peer->>'lk' is distinct from rec.key or peer->>'l' is distinct from val->>'l'
        or peer->>'d' is distinct from val->>'d' or peer->>'dir' is distinct from 'FR'
        or jsonb_typeof(peer->'q') is distinct from 'number' or (peer->>'q')::numeric<>-qty
        or (txk='이동출고' and (val->>'w' is distinct from 'F' or peer->>'k' is distinct from '이동입고' or peer->>'w' is distinct from 'R'))
        or (txk='이동입고' and (val->>'w' is distinct from 'R' or peer->>'k' is distinct from '이동출고' or peer->>'w' is distinct from 'F')) then
        raise exception using errcode='42501',message='해동은 냉동고→냉장고 양쪽 전표를 함께 등록해야 합니다.';
      end if;
    elsif val ?| array['lk','dir'] then
      raise exception using errcode='42501',message='일반 입출고를 이동 전표에 연결할 수 없습니다.';
    end if;
    -- Match the lot's price, preventing a fabricated price for a shared lot.
    -- New prices are allowed on newly created incoming lots only.
    if coalesce(jsonb_typeof(val->'unitPrice'),'null') not in ('number','null')
      or (val->>'unitPrice')::numeric is distinct from nullif(lot->>'p','')::numeric then
      raise exception using errcode='42501',message='로트 단가와 일치하지 않습니다. 기존 단가 수정은 관리자에게 요청하세요.';
    end if;
    price:=(val->>'unitPrice')::numeric;
    if coalesce(jsonb_typeof(val->'amount'),'null') not in ('number','null')
      or (val->>'amount')::numeric is distinct from round(abs(qty)*price,6) then
      raise exception using errcode='22023',message='전표 금액을 확인하세요.';
    end if;
  end loop;
  return public.erp_commit_inventory(p_request,p_patches);
end $$;
revoke all on function public.erp_append_inventory(text,jsonb) from public,anon,authenticated;
grant execute on function public.erp_append_inventory(text,jsonb) to authenticated;

commit;
