-- Paired movement rows may live in different documents. Check the final
-- state at transaction commit rather than rejecting the first leg in flight.
create function public.erp_require_paired_void() returns trigger
language plpgsql volatile security definer set search_path=pg_catalog as $$
declare
  entry record;
  counterpart jsonb;
begin
  for entry in
    select n.key id,n.value v
    from jsonb_each(coalesce(new.data->'tx','{}')) n
    where n.value->>'k' in ('이동입고','이동출고')
      and coalesce(n.value->'vd','null') not in ('null','false','0','""')
      and n.value->'vd' is distinct from old.data->'tx'->n.key->'vd'
  loop
    select d.data->'tx'->(entry.v->>'lk') into counterpart
    from public.docs d where d.coll='ledger' and (d.data->'tx') ? (entry.v->>'lk')
    order by d.id limit 1;
    if counterpart is null or counterpart->>'lk' is distinct from entry.id
       or counterpart->>'l' is distinct from entry.v->>'l'
       or counterpart->>'d' is distinct from entry.v->>'d'
       or counterpart->>'w' is not distinct from entry.v->>'w'
       or coalesce(counterpart->'vd','null') in ('null','false','0','""')
       or (counterpart->>'q')::numeric is distinct from -(entry.v->>'q')::numeric then
      raise exception using errcode='MST04',message='연결된 해동·재냉동 기록을 함께 취소해야 합니다. 화면을 새로고침하고 다시 시도하세요.';
    end if;
  end loop;
  return null;
end;
$$;
revoke all on function public.erp_require_paired_void() from public, anon, authenticated;
create constraint trigger erp_require_paired_void
after update on public.docs deferrable initially deferred
for each row when(new.coll='ledger') execute function public.erp_require_paired_void();
