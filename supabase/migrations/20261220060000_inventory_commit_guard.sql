-- Serialize inventory commits before validating the current lot balances.
-- The gate changes no existing document or transaction.
create table if not exists public.erp_ledger_write_gate (
  id smallint primary key check (id = 1),
  revision bigint not null default 0
);
alter table public.erp_ledger_write_gate enable row level security;
revoke all on public.erp_ledger_write_gate from public, anon, authenticated;
insert into public.erp_ledger_write_gate (id) values (1) on conflict (id) do nothing;

create or replace function public.erp_guard_ledger_write()
returns trigger
language plpgsql
volatile
security definer
set search_path = pg_catalog
as $$
declare
  previous_tx jsonb := '{}'::jsonb;
  next_tx jsonb := coalesce(new.data->'tx', '{}'::jsonb);
  violation record;
begin
  if tg_op = 'UPDATE' then
    previous_tx := coalesce(old.data->'tx', '{}'::jsonb);
  end if;
  if previous_tx = next_tx then return new; end if;

  -- A row update serializes commits and fails closed at stricter transaction
  -- isolation levels instead of validating against a stale transaction snapshot.
  update public.erp_ledger_write_gate set revision = revision + 1 where id = 1;
  if not found then raise exception '재고 검증을 잠시 사용할 수 없습니다.'; end if;

  with changed as materialized (
    select a.key as old_key, a.value as a, b.value as b
    from jsonb_each(previous_tx) a
    full join jsonb_each(next_tx) b using (key)
    where a.value is distinct from b.value
  ), entries as (
    select c.a as tx, -1 as sign, null::numeric as expected from changed c
    union all
    select c.b, 1,
      case when c.old_key is null and c.b->>'k' = '조정'
              and jsonb_typeof(c.b->'adjFrom') = 'number'
           then (c.b->>'adjFrom')::numeric end
    from changed c
  ), lot_codes as materialized (
    select distinct e.tx->>'l' as lot from entries e where e.tx->>'l' <> ''
  ), lot_types as materialized (
    select c.lot, coalesce((
      select d.data->'lots'->c.lot->>'c'
      from public.docs d
      where d.coll = 'lots' and (d.data->'lots') ? c.lot
      order by d.id limit 1
    ), 'M') as cat
    from lot_codes c
  ), delta as materialized (
    select t.lot, case when t.cat in ('M','') then e.tx->>'w' else '*' end as wh,
      sum(e.sign*(e.tx->>'q')::numeric) as change, max(e.expected) as expected
    from entries e join lot_types t on t.lot = e.tx->>'l'
    where e.tx->>'w' in ('F','R','A')
      and e.tx->>'q' ~ '^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?$'
      and coalesce(e.tx->'vd','null'::jsonb) in ('null','false','0','""')
    group by 1,2
  ), demand as materialized (
    select * from delta where change < 0 or expected is not null
  ), balance as (
    select x.lot,x.wh,x.change,x.expected,coalesce((
      select sum((r.value->>'q')::numeric)
      from public.docs d
      cross join lateral jsonb_each(coalesce(d.data->'tx','{}'::jsonb)) r
      where d.coll='ledger' and r.value->>'l'=x.lot
        and r.value->>'w' in ('F','R','A')
        and (x.wh='*' or r.value->>'w'=x.wh)
        and r.value->>'q' ~ '^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?$'
        and coalesce(r.value->'vd','null'::jsonb) in ('null','false','0','""')
    ),0) as live
    from demand x
  )
  select * into violation
  from balance
  where (expected is not null and round(live-expected,9) <> 0)
    or (change < 0 and round(live+change,9) < 0)
  order by lot,wh limit 1;

  if found then
    raise exception using errcode = 'MST01', message = format(
      '저장 직전 재고가 다르거나 부족합니다. 로트 %s · %s현재 잔량 %s. 재고를 다시 확인하고 저장하세요.',
      violation.lot, case violation.wh when 'F' then '냉동고 ' when 'R' then '냉장고 '
        when 'A' then '실온 ' else '' end,
      trim_scale(round(violation.live,3))
    );
  end if;
  return new;
end;
$$;

revoke all on function public.erp_guard_ledger_write() from public, anon, authenticated;
create trigger erp_guard_ledger_write
before insert or update of data on public.docs
for each row when (new.coll = 'ledger')
execute function public.erp_guard_ledger_write();
