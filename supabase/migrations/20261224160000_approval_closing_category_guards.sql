-- 1) [2026-12-25 수정] 새 계정은 관리자 승인 없이 바로 사용합니다. (원래 이 파일은 2026-12-24에 새 계정을 'pending' 대기로 되돌렸으나, 같은 날 저녁 사용자 지시로 승인 없이 바로 사용하도록 되돌렸습니다. 운영 DB 변경은 20261225190000_signup_auto_approve.sql)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare first_user boolean;
begin
  perform pg_advisory_xact_lock(424242);
  select not exists(select 1 from public.profiles) into first_user;
  insert into public.profiles(id, email, name, role, status, approved_at)
  values (
    new.id, new.email,
    coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1)),
    case when first_user then 'admin' else 'staff' end,
    'approved',
    now()
  );
  return new;
end $$;
alter table public.profiles alter column status set default 'approved';

-- 2) 월 마감은 관리자만, 끝난 달만 할 수 있습니다. (마감 취소는 기존 삭제 정책으로 관리자만 가능)
-- 스냅샷 트리거(zy_...)보다 먼저 실행되도록 이름을 정했습니다.
create or replace function public.erp_check_closing() returns trigger
language plpgsql volatile security definer set search_path = pg_catalog as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception using errcode='42501', message='관리자만 마감할 수 있습니다.';
  end if;
  if tg_op='INSERT' and new.id >= to_char(clock_timestamp() at time zone 'Asia/Seoul','YYYY-MM') then
    raise exception using errcode='MST02', message='이 달이 끝난 뒤 마감할 수 있습니다.';
  end if;
  return new;
end;
$$;
revoke all on function public.erp_check_closing() from public, anon, authenticated;
drop trigger if exists erp_check_closing on public.docs;
create trigger erp_check_closing before insert or update of data on public.docs
for each row when (new.coll = 'closings') execute function public.erp_check_closing();

-- 3) 다른 구분의 로트를 원료육으로 바꾸면 재고를 창고별로 세게 됩니다.
-- 실온 기록이 있거나 창고별 잔량이 음수가 되는 날이 있으면 막습니다.
create or replace function public.erp_check_lot_category() returns trigger
language plpgsql volatile security definer set search_path = pg_catalog as $$
declare
  changed text[];
  bad record;
begin
  select array_agg(n.key) into changed
  from jsonb_each(coalesce(new.data->'lots','{}')) n
  join jsonb_each(coalesce(old.data->'lots','{}')) o using (key)
  where coalesce(nullif(n.value->>'c',''),'M')='M' and coalesce(nullif(o.value->>'c',''),'M')<>'M';
  if changed is null then return new; end if;

  update public.erp_ledger_write_gate set revision=revision+1 where id=1;
  if not found then raise exception '재고 검증을 잠시 사용할 수 없습니다.'; end if;

  with days as (
    select r.value->>'l' lot, r.value->>'w' wh, r.value->>'d' tx_day, sum((r.value->>'q')::numeric) q
    from public.docs d cross join lateral jsonb_each(coalesce(d.data->'tx','{}')) r
    where d.coll='ledger' and r.value->>'l'=any(changed) and r.value->>'w' in ('F','R','A')
      and coalesce(r.value->'vd','null') in ('null','false','0','""')
      and r.value->>'q' ~ '^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$'
    group by 1,2,3
  ), runs as (
    select *, sum(q) over (partition by lot,wh order by tx_day) balance from days
  )
  select * into bad from runs where wh='A' or round(balance,9)<0 order by tx_day,lot limit 1;
  if found then
    raise exception using errcode='MST05',
      message=format('%s 기록 때문에 원료육으로 바꿀 수 없습니다. 새 로트로 등록하세요.',bad.tx_day);
  end if;
  return new;
end;
$$;
revoke all on function public.erp_check_lot_category() from public, anon, authenticated;
drop trigger if exists erp_check_lot_category on public.docs;
create trigger erp_check_lot_category before update of data on public.docs
for each row when (new.coll = 'lots') execute function public.erp_check_lot_category();
