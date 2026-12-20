-- Validate inventory against Korean business dates and freeze closed-period prices.
-- Existing inventory and closing documents are left intact by this migration.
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
  today text := to_char(clock_timestamp() at time zone 'Asia/Seoul','YYYY-MM-DD');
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

  if exists (
    select 1 from jsonb_each(next_tx) n
    where n.value->>'d' > today
      and n.value->>'d' is distinct from previous_tx->n.key->>'d'
  ) then
    raise exception using errcode='MST04',message='미래 날짜의 재고 전표는 등록할 수 없습니다.';
  end if;
  if exists (
    select 1 from jsonb_each(next_tx) n
    where not previous_tx ? n.key and n.value->>'k'='조정'
      and (jsonb_typeof(n.value->'adjFrom') is distinct from 'number'
        or (n.value->>'d' < today and n.value->>'adjBasis' is distinct from 'day-end'))
  ) then
    raise exception using errcode='MST04',message='화면을 새로고침한 뒤 실사 날짜와 장부 재고를 다시 확인하세요.';
  end if;

  with changed as materialized (
    select a.key as old_key, a.value as a, b.value as b
    from jsonb_each(previous_tx) a
    full join jsonb_each(next_tx) b using (key)
    where a.value is distinct from b.value
  ), entries as (
    select c.a as tx, -1 as sign, null::numeric as expected, null::text as count_day from changed c
    union all
    select c.b, 1,
      case when c.old_key is null and c.b->>'k' = '조정'
              and jsonb_typeof(c.b->'adjFrom') = 'number'
           then (c.b->>'adjFrom')::numeric end,
      case when c.old_key is null and c.b->>'k' = '조정' then c.b->>'d' end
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
      sum(e.sign*(e.tx->>'q')::numeric) as change, max(e.expected) as expected,
      max(e.count_day) as count_day, count(e.count_day) as adjustments
    from entries e join lot_types t on t.lot = e.tx->>'l'
    where e.tx->>'w' in ('F','R','A')
      and e.tx->>'q' ~ '^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?$'
      and coalesce(e.tx->'vd','null'::jsonb) in ('null','false','0','""')
    group by 1,2
  ), demand as materialized (
    select * from delta where change < 0 or expected is not null
  ), balance as (
    select x.*,q.live,q.dated from demand x cross join lateral (
      select coalesce(sum((r.value->>'q')::numeric) filter(where r.value->>'d'<=today),0) as live,
             coalesce(sum((r.value->>'q')::numeric) filter(where r.value->>'d'<=x.count_day),0) as dated
      from public.docs d
      cross join lateral jsonb_each(coalesce(d.data->'tx','{}'::jsonb)) r
      where d.coll='ledger' and r.value->>'l'=x.lot
        and r.value->>'w' in ('F','R','A')
        and (x.wh='*' or r.value->>'w'=x.wh)
        and r.value->>'q' ~ '^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?$'
        and coalesce(r.value->'vd','null'::jsonb) in ('null','false','0','""')
    ) q
  )
  select * into violation
  from balance
  where adjustments > 1 or (expected is not null and round(dated-expected,9) <> 0)
    or (change < 0 and round(live+change,9) < 0)
  order by lot,wh limit 1;

  if found then
    raise exception using errcode = 'MST01', message = format(
      '저장 직전 재고가 다르거나 부족합니다. 로트 %s · %s장부 잔량 %s. 재고를 다시 확인하고 저장하세요.',
      violation.lot, case violation.wh when 'F' then '냉동고 ' when 'R' then '냉장고 '
        when 'A' then '실온 ' else '' end,
      trim_scale(round(case when violation.expected is null then violation.live else violation.dated end,3))
    );
  end if;
  return new;
end;
$$;

create or replace function public.erp_fill_closing_snapshot() returns trigger
language plpgsql volatile security definer set search_path=pg_catalog as $$
declare
  cutoff text;
  snapshot jsonb;
  totals jsonb;
  prices jsonb;
begin
  if new.id !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception using errcode='22023',message='마감할 달을 확인하세요.';
  end if;
  if tg_op='UPDATE' then
    -- Preserve the original snapshot even when document metadata changes.
    new.data := (new.data-'rows'-'tot'-'prices'-'ym') ||
      (select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each(old.data)
       where key in ('rows','tot','prices','ym'));
    return new;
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
  ), month_lots as (
    select distinct v->>'l' lot from entries
    where left(v->>'d',7)=new.id and v->>'k' in ('입고','출고') and v->>'l'<>''
  ), lot_prices as (
    select coalesce(jsonb_object_agg(x.lot,m.l->'p'),'{}') prices
    from month_lots x
    left join lateral (
      select d.data->'lots'->x.lot l from public.docs d
      where d.coll='lots' and (d.data->'lots') ? x.lot order by d.id limit 1
    ) m on true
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
                     'A',coalesce(sum(a) filter(where c='M' and u='kg'),0)),(select lot_prices.prices from lot_prices)
  into snapshot,totals,prices from placed where f<>0 or r<>0 or a<>0;
  new.data := (new.data - 'rows' - 'tot' - 'prices') || jsonb_build_object('rows',snapshot,'tot',totals,'prices',prices,'ym',new.id);
  return new;
end;
$$;

-- Check only new lots and changed dates/categories so legacy lots can still
-- receive unrelated edits without any rewrite of existing stock documents.
create function public.erp_check_lot_dates() returns trigger
language plpgsql volatile security definer set search_path=pg_catalog as $$
declare
  prior jsonb := '{}'::jsonb;
  changed record;
  intake text;
  made text;
  expiry text;
begin
  if tg_op='UPDATE' then prior:=coalesce(old.data->'lots','{}'); end if;
  for changed in
    select n.key id,n.value lot,prior->n.key previous
    from jsonb_each(coalesce(new.data->'lots','{}')) n
    where prior->n.key is null or exists (
      select 1 from unnest(array['c','i','m','e']) k
      where nullif(n.value->>k,'') is distinct from nullif(prior->n.key->>k,'')
    )
  loop
    intake:=nullif(changed.lot->>'i','');
    made:=nullif(changed.lot->>'m','');
    expiry:=nullif(changed.lot->>'e','');
    if intake is null or intake !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or made !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or expiry !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception using errcode='MST05',message='로트의 입고일·제조일·소비기한을 확인하세요.';
    end if;
    perform intake::date,made::date,expiry::date;
    if coalesce(nullif(changed.lot->>'c',''),'M') in ('M','P','S') and expiry is null then
      raise exception using errcode='MST05',message='소비기한을 입력하세요.';
    end if;
    if made>intake or expiry<intake then
      raise exception using errcode='MST05',message='제조일은 입고일 이전, 소비기한은 입고일 이후여야 합니다.';
    end if;
    if intake is distinct from nullif(changed.previous->>'i','') then
      if intake>to_char(clock_timestamp() at time zone 'Asia/Seoul','YYYY-MM-DD') then
        raise exception using errcode='MST05',message='미래 날짜는 입고일로 등록할 수 없습니다.';
      end if;
      if changed.previous is not null then
        update public.erp_ledger_write_gate set revision=revision+1 where id=1;
        if not found then raise exception '재고 검증을 잠시 사용할 수 없습니다.'; end if;
        if exists (
          select 1 from public.docs d cross join lateral jsonb_each(coalesce(d.data->'tx','{}')) r
          where d.coll='ledger' and r.value->>'l'=changed.id and r.value->>'d'<intake
            and coalesce(r.value->'vd','null') in ('null','false','0','""')
        ) then
          raise exception using errcode='MST05',message='입고일보다 앞선 전표가 있습니다.';
        end if;
      end if;
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.erp_check_lot_dates() from public,anon,authenticated;
create trigger erp_check_lot_dates before insert or update of data on public.docs
for each row when(new.coll='lots') execute function public.erp_check_lot_dates();
