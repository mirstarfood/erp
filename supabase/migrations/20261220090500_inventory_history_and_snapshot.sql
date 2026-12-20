-- Validate chronology after the existing stock trigger obtains the shared gate.
create function public.erp_check_stock_chronology() returns trigger
language plpgsql volatile security definer set search_path=pg_catalog as $$
declare
  previous jsonb := '{}'::jsonb;
  next_rows jsonb := coalesce(new.data->'tx','{}');
  prior_doc text;
  bad record;
begin
  if tg_op='UPDATE' then previous:=coalesce(old.data->'tx','{}');prior_doc:=old.id;end if;
  if previous=next_rows then return new;end if;
  with raw_diff as materialized (
    select a.value o,b.value n from jsonb_each(previous) a full join jsonb_each(next_rows) b using(key)
    where a.value is distinct from b.value
  ), affected as materialized (
    select q->>'l' lot,q->>'w' wh,min(q->>'d') since
    from (
      select n q from raw_diff where coalesce(n->'vd','null') in ('null','false','0','""')
        and n->>'q' ~ '^-[0-9]'
      union all
      select o from raw_diff where coalesce(o->'vd','null') in ('null','false','0','""')
        and o->>'q' ~ '^[0-9]' and (o->>'q')::numeric>0
        and (n is null or n->>'q' is distinct from o->>'q' or n->>'d' is distinct from o->>'d'
             or n->>'l' is distinct from o->>'l' or n->>'w' is distinct from o->>'w'
             or coalesce(n->'vd','null') not in ('null','false','0','""'))
    ) x
    where q->>'l'<>'' and q->>'w' in ('F','R','A') and q->>'d' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    group by 1,2
  ), meta as materialized (
    select a.*,m.l from affected a
    left join lateral (select d.data->'lots'->a.lot l from public.docs d where d.coll='lots' and (d.data->'lots') ? a.lot order by d.id limit 1) m on true
  ), keys as materialized (
    select lot, case when coalesce(l->>'c','M') in ('M','') then wh else '*' end wh, min(since) since, min(nullif(l->>'i','')) intake
    from meta group by 1,2
  ), all_rows as (
    select r.value v from public.docs d cross join lateral jsonb_each(coalesce(d.data->'tx','{}')) r
      where d.coll='ledger' and d.id is distinct from prior_doc
    union all select value from jsonb_each(next_rows)
  ), day_balances as (
    select k.lot,k.wh,k.since,k.intake,r.v->>'d' tx_day,sum((r.v->>'q')::numeric) delta
    from keys k join all_rows r on r.v->>'l'=k.lot and (k.wh='*' or k.wh=r.v->>'w')
    where r.v->>'w' in ('F','R','A') and coalesce(r.v->'vd','null') in ('null','false','0','""')
      and r.v->>'q' ~ '^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$'
    group by 1,2,3,4,5
  ), runs as (
    select *,sum(delta) over(partition by lot,wh order by tx_day) balance from day_balances
  )
  select lot,tx_day,balance into bad from (
    select lot,tx_day,balance from runs where tx_day>=since and round(balance,9)<0
    union all select lot,since as tx_day,0::numeric from keys where since<intake
  ) v order by tx_day,lot limit 1;
  if found then
    raise exception using errcode='MST03',message=format('%s 기준 로트 %s의 재고 이력과 맞지 않습니다. 입고일과 해당 날짜의 창고 잔량을 확인하세요.',bad.tx_day,bad.lot);
  end if;
  return new;
end;
$$;
revoke all on function public.erp_check_stock_chronology() from public, anon, authenticated;
create trigger zy_erp_check_stock_chronology before insert or update of data on public.docs
for each row when(new.coll='ledger') execute function public.erp_check_stock_chronology();

-- When a month closes, derive the ledger snapshot on the server inside the gate
-- rather than trusting a snapshot prepared earlier in a browser.
create function public.erp_fill_closing_snapshot() returns trigger
language plpgsql volatile security definer set search_path=pg_catalog as $$
declare
  cutoff text;
  snapshot jsonb;
  totals jsonb;
begin
  if new.id !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception using errcode='22023',message='마감할 달을 확인하세요.';
  end if;
  cutoff:=to_char((new.id||'-01')::date+interval '1 month'-interval '1 day','YYYY-MM-DD');
  with entries as materialized (
    select r.key id, r.value v from public.docs d cross join lateral jsonb_each(coalesce(d.data->'tx','{}')) r
    where d.coll='ledger' and r.value->>'w' in ('F','R','A')
      and r.value->>'q' ~ '^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$'
  ), active as materialized (
    select e.* from entries e left join entries peer on peer.id=e.v->>'lk'
    where coalesce(e.v->'vd','null') in ('null','false','0','""')
      and coalesce(peer.v->'vd','null') in ('null','false','0','""')
  ), bal as (
    select v->>'l' lot,round(coalesce(sum((v->>'q')::numeric) filter(where v->>'w'='F'),0),3) f,
      round(coalesce(sum((v->>'q')::numeric) filter(where v->>'w'='R'),0),3) r,
      round(coalesce(sum((v->>'q')::numeric) filter(where v->>'w'='A'),0),3) a
    from active where v->>'d'<=cutoff and v->>'l'<>'' group by 1
  ), names as (
    select b.*,m.l,coalesce(nullif(m.l->>'c',''),'M') c,coalesce(
      case when m.l->>'s' in ('F','R','A') then m.l->>'s' end,
      (select x.v->>'w' from active x where x.v->>'l'=b.lot order by x.v->>'d',x.v->>'at',x.id limit 1),
      case when m.l->>'c' in ('S','K','U') then 'A' else 'F' end) store
    from bal b
    left join lateral (select d.data->'lots'->b.lot l from public.docs d where d.coll='lots' and (d.data->'lots') ? b.lot order by d.id limit 1) m on true
  ), placed as (
    select lot,l,c,case when c='M' then '' else store end s,
      case when c='M' then f when store='F' then f+r+a else 0 end f,
      case when c='M' then r when store='R' then f+r+a else 0 end r,
      case when c='M' then a when store='A' then f+r+a else 0 end a,
      coalesce(nullif(l->>'u',''),case when c in ('M','S') then 'kg' else '개' end) u
    from names
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'l',lot,'c',c,'t',coalesce(l->>'t',''),'n',coalesce(l->>'n',''),'o',coalesce(l->>'o',''),
    'v',coalesce(l->>'v',''),'b',coalesce(l->>'b',''),'i',coalesce(l->>'i',''),'e',coalesce(l->>'e',''),
    'u',u,'p',l->'p','s',s,'F',f,'R',r,'A',a
  ) order by c,l->>'t',l->>'n',l->>'e',lot),'[]'),
  jsonb_build_object('F',coalesce(sum(f) filter(where c='M' and u='kg'),0),
                     'R',coalesce(sum(r) filter(where c='M' and u='kg'),0),
                     'A',coalesce(sum(a) filter(where c='M' and u='kg'),0))
  into snapshot,totals from placed where f<>0 or r<>0 or a<>0;
  new.data := (new.data - 'rows' - 'tot') || jsonb_build_object('rows',snapshot,'tot',totals,'ym',new.id);
  return new;
end;
$$;
revoke all on function public.erp_fill_closing_snapshot() from public, anon, authenticated;
create trigger zy_erp_fill_closing_snapshot before insert or update of data on public.docs
for each row when(new.coll='closings') execute function public.erp_fill_closing_snapshot();
