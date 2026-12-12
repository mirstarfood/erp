-- Apply together with both clients. Only this function may append/void ledger entries.
create policy stock_rpc_insert on public.docs as restrictive for insert to authenticated
  with check (coll <> 'ledger');
create policy stock_rpc_update on public.docs as restrictive for update to authenticated
  using (coll <> 'ledger') with check (coll <> 'ledger');
create policy stock_rpc_delete on public.docs as restrictive for delete to authenticated
  using (coll <> 'ledger');

create or replace function public.stock_commit(p jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  rows_in jsonb := p->'rows';
  patch jsonb := p->'lot';
  r jsonb; a jsonb; b jsonb; existing jsonb; lot jsonb;
  lid text; target text; doc text; rid text; day_key date;
  qty numeric; balance numeric; floor_after numeric; writes jsonb := '{}'; undo boolean := p ? 'cancel';
  meta jsonb; source text; receipt jsonb;
begin
  if actor is null or not public.is_approved() then raise exception 'STOCK_DENIED'; end if;
  -- Global lock covers duplicate requests, paired movement legs and legacy split records.
  perform pg_advisory_xact_lock(12122026,30);
  if undo then
    select e.value into a from public.docs d cross join lateral jsonb_each(d.data->'tx') e
      where d.coll='ledger' and e.key=p->>'cancel';
    if a is null then raise exception 'STOCK_MISSING'; end if;
    if a ? 'vd' then return 'duplicate'; end if;
    rows_in:=jsonb_build_array(a||jsonb_build_object('_id',p->>'cancel'));
    if a ? 'lk' then
      select e.value into b from public.docs d cross join lateral jsonb_each(d.data->'tx') e
        where d.coll='ledger' and e.key=a->>'lk';
      if b is null or b->>'lk' is distinct from p->>'cancel' then raise exception 'STOCK_PAIR'; end if;
      if b ? 'vd' then return 'duplicate'; end if;
      rows_in:=rows_in||jsonb_build_array(b||jsonb_build_object('_id',a->>'lk'));
    end if;
  end if;
  if jsonb_typeof(rows_in) is distinct from 'array' or jsonb_array_length(rows_in) not in (1,2) then raise exception 'STOCK_INVALID'; end if;
  a:=rows_in->0; b:=rows_in->1; lid:=a->>'l';day_key:=(a->>'d')::date;
  if lid is null or day_key is null or day_key::text<>a->>'d' then raise exception 'STOCK_INVALID'; end if;
  if b is not null then
    if not coalesce(b->>'l'=lid and b->>'d'=a->>'d' and b->>'lk'=a->>'_id' and a->>'lk'=b->>'_id'
      and b->>'_id'<>a->>'_id' and (b->>'q')::numeric=-(a->>'q')::numeric
      and (a->>'w')||(b->>'w') in ('FR','RF')
      and (a->>'k')||(b->>'k') in ('이동입고이동출고','이동출고이동입고'),false) then raise exception 'STOCK_PAIR'; end if;
  elsif a ? 'lk' or coalesce(a->>'k','') not in ('입고','출고','조정','기초') then raise exception 'STOCK_PAIR';
  end if;
  if not undo then
    select e.value into existing from public.docs d cross join lateral jsonb_each(d.data->'tx') e
      where d.coll='ledger' and e.key=a->>'_id';
    if existing is not null then
      if existing->>'by'=actor::text and (existing-'vd'-'at')=(a-'_id'-'at'-'by')||jsonb_build_object('by',actor)
        then return 'duplicate'; end if;
      raise exception 'STOCK_CONFLICT';
    end if;
    if b is not null and exists(select from public.docs where coll='ledger' and (data->'tx') ? (b->>'_id')) then raise exception 'STOCK_CONFLICT'; end if;
  end if;
  if exists(select from public.docs where coll='closings' and id=left(day_key::text,7)) then raise exception 'STOCK_CLOSED'; end if;
  select data->'lots'->lid,id into lot,source from public.docs where coll='lots' and (data->'lots') ? lid;
  if not undo and jsonb_typeof(patch)='object' then
    receipt:=patch->'rec';
    if a->>'k'<>'입고' or patch->>'id' is distinct from lid or jsonb_typeof(receipt) is distinct from 'object'
      then raise exception 'STOCK_INVALID'; end if;
    if lot is null then
      if patch ? 'merge' or nullif(receipt->>'n','') is null or coalesce(receipt->>'c','') not in ('M','P','K','S')
        then raise exception 'STOCK_MISSING'; end if;
      source:=to_char(now() at time zone 'Asia/Seoul','YYYY-MM');
      lot:=receipt||jsonb_build_object('by',actor);
    else
      if (patch->>'merge') is distinct from 'true' or (receipt-'p'-'s'-'it')<>'{}' then raise exception 'STOCK_CONFLICT'; end if;
      lot:=lot||receipt;
    end if;
    insert into public.docs(coll,id,data,updated_by) values('lots',source,jsonb_build_object('lots',jsonb_build_object(lid,lot)),actor)
      on conflict(coll,id) do update set data=public.jsonb_deep_merge(public.docs.data,excluded.data),updated_at=now(),updated_by=actor;
  end if;
  if lot is null then raise exception 'STOCK_MISSING'; end if;
  if not undo and lot ? 'boxPacks' and lot->>'boxPacks' is not null and
    (coalesce(lot->>'u','')<>'팩' or lot->>'c'<>'P' or lot->>'boxPacks' !~ '^[1-9][0-9]{0,5}$'
     or coalesce((lot->>'packKg')::numeric,0) not between 0.001 and 99999.999)
  then raise exception 'STOCK_PACK'; end if;
  if b is not null and coalesce(lot->>'c','M')<>'M' then raise exception 'STOCK_PAIR'; end if;
  for r in select value from jsonb_array_elements(rows_in) loop
    rid:=r->>'_id';target:=r->>'w';qty:=(r->>'q')::numeric;
    if rid is null or target is null or target not in ('F','R','A') or qty is null or qty=0 or abs(qty)>1000000000
      or (not undo and (rid !~ '^[a-zA-Z0-9_-]{3,100}$' or r ? 'vd' or r->>'k'='기초' or round(qty,2)<>qty
          or (r->>'k' in ('출고','이동출고') and qty>0) or (r->>'k' in ('입고','이동입고') and qty<0)))
      then raise exception 'STOCK_INVALID'; end if;
    if not undo and lot->>'u'='팩' and trunc(qty)<>qty then raise exception 'STOCK_PACK'; end if;
    if not undo and coalesce(lot->>'c','M')='M' and target='A' then raise exception 'STOCK_INVALID'; end if;
    with entries as materialized (
      select e.key,e.value t from public.docs d cross join lateral jsonb_each(d.data->'tx') e
      where d.coll='ledger' and e.value->>'l'=lid
    )
    , daily as (
      select (t->>'d')::date as day,sum((t->>'q')::numeric) as change from entries x
      where not t ? 'vd' and (coalesce(lot->>'c','M')<>'M' or t->>'w'=target)
        and not exists(select 1 from entries y where y.t->'vd'->>'pairedId'=x.key and y.key=x.t->>'lk')
      group by 1
    ), running as (
      select day,sum(sum(change)) over(order by day) as closing
      from (select * from daily union all select day_key,0::numeric) s group by day
    )
    select (select sum(change) from daily),min(closing) filter(where day>=day_key)
      into balance,floor_after from running;
    balance:=coalesce(balance,0);
    if not undo and r->>'k'='조정' and balance is distinct from (p->>'expected')::numeric then raise exception 'STOCK_STALE'; end if;
    if undo then qty:=-qty; end if;
    if qty<0 and least(balance,floor_after)+qty<0 then raise exception 'STOCK_SHORT'; end if;
    if undo then
      select id into doc from public.docs where coll='ledger' and (data->'tx') ? rid;
      meta:=jsonb_build_object('by',actor,'at',clock_timestamp(),'why',left(p->>'why',500));
      update public.docs set data=jsonb_set(data,array['tx',rid,'vd'],meta),updated_by=actor,updated_at=clock_timestamp()
        where coll='ledger' and id=doc;
    else
      writes:=writes||jsonb_build_object(rid,(r-'_id')||jsonb_build_object('by',actor,'at',clock_timestamp()));
    end if;
  end loop;
  if not undo then
    doc:='rpc-'||day_key::text||'-'||substr(md5(a->>'_id'),1,1);
    insert into public.docs(coll,id,data,updated_by) values('ledger',doc,jsonb_build_object('tx',writes),actor)
      on conflict(coll,id) do update set data=jsonb_set(public.docs.data,'{tx}',(public.docs.data->'tx')||(excluded.data->'tx')),
      updated_at=clock_timestamp(),updated_by=actor;
  end if;
  return 'saved';
end $$;
revoke all on function public.stock_commit(jsonb) from public, anon;
grant execute on function public.stock_commit(jsonb) to authenticated;
