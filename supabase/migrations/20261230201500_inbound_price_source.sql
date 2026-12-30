-- Ordinary inbound/outbound correction. Ledger and (only when unused by any
-- other record) intake-lot corrections are atomic. Existing guards still run.
-- Keep the old RPC for already-open clients; no existing records are rewritten.
create or replace function public.erp_edit_ledger_record_details(
  p_doc text, p_id text, p_expected jsonb, p_lot_expected jsonb, p_changes jsonb, p_reason text
) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare
  r jsonb; lot jsonb; lot_doc text; next_r jsonb; next_lot jsonb;
  hist jsonb; ev jsonb; old_fields jsonb; new_fields jsonb;
  q numeric; price numeric; amount jsonb; new_date text; new_wh text;
  new_note text; dest text; purpose text; made text; expiry text; vendor text; origin text; brand text;
  item jsonb; vendor_key text; brand_key text; item_vendor text; item_brand text;
  only_intake boolean; price_source boolean; stock_changed boolean; price_changed boolean; lot_changed boolean;
  today text:=to_char(clock_timestamp() at time zone 'Asia/Seoul','YYYY-MM-DD');
begin
  -- This function serializes with inventory/closing guards, so it uses the
  -- gate's privileges but explicitly validates the caller (including viewers).
  if auth.uid() is null or not exists(select 1 from public.profiles
      where id=auth.uid() and status='approved' and role in ('admin','staff')) then
    raise insufficient_privilege;
  end if;
  if coalesce(p_doc,'')='' or coalesce(p_id,'')='' or jsonb_typeof(p_expected) is distinct from 'object'
     or jsonb_typeof(p_lot_expected) is distinct from 'object' or jsonb_typeof(p_changes) is distinct from 'object'
     or p_changes - array['q','d','w','nt','to','pr','unitPrice','m','e','v','o','b']::text[] <> '{}'::jsonb
     or length(trim(coalesce(p_reason,''))) not between 1 and 300 then
    raise exception using errcode='22023',message='수정 항목과 수정 사유를 확인하세요.';
  end if;
  -- Older live deployments may intentionally omit the optional write-lock
  -- table. A separate branch guarantees PostgreSQL does not plan a query
  -- against a missing relation. An existing locked row is still enforced.
  if to_regclass('public.erp_write_lock') is not null then
    if exists(select 1 from public.erp_write_lock where id=1 and locked) then
      raise exception using errcode='MST04',message='자료 등록이 잠겨 있습니다.';
    end if;
  end if;
  select d.id,d.data->'lots'->(p_expected->>'l') into lot_doc,lot
    from public.docs d where d.coll='lots' and (d.data->'lots') ? (p_expected->>'l') order by d.id limit 1 for update;
  select d.data->'tx'->p_id into r from public.docs d where d.coll='ledger' and d.id=p_doc for update;
  -- Serialize checks with commits and closures. Other document updates use
  -- the existing gate trigger. A concurrent incompatible edit rolls back.
  update public.erp_ledger_write_gate set revision=revision+1 where id=1;
  if not found then raise exception '재고 검증을 잠시 사용할 수 없습니다.'; end if;
  if r is null or r is distinct from p_expected or lot is null or lot is distinct from p_lot_expected then
    raise exception using errcode='MST04',message='다른 곳에서 기록이 변경되었습니다. 새로고침 후 다시 확인하세요.';
  end if;
  if coalesce(r->>'k','') not in ('입고','출고') or coalesce(r->'vd','null') not in ('null','false','0','""')
     or coalesce(r->>'lk','')<>'' or coalesce(trim(r->>'parcelNo'),'')<>'' or coalesce(r->>'to','') like '%택배%' or coalesce(r->>'nt','') like '%택배%'
     or coalesce(r->>'q','') !~ '^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$'
     or (r->>'q')::numeric=0 or (r->>'k'='입고') is distinct from ((r->>'q')::numeric>0)
     or coalesce(r->>'w','') not in ('F','R','A') then
    raise exception using errcode='MST04',message='일반 입고·출고만 수정할 수 있습니다. 택배·연결 이동·취소 기록은 별도 확인하세요.';
  end if;
  only_intake:=r->>'k'='입고' and not exists(
    select 1 from public.docs d cross join lateral jsonb_each(coalesce(d.data->'tx','{}')) v
    where d.coll='ledger' and v.value->>'l'=r->>'l'
          and (d.id<>p_doc or v.key<>p_id)
  );
  -- A single purchase receipt continues to own the remaining stock cost
  -- even after normal thaw/withdrawal. Never reprice mixed-source lots,
  -- count-adjusted inventory or earlier outbound rows whose explicit null
  -- price would take the new lot price instead of their original value.
  price_source:=r->>'k'='입고' and not exists(
    select 1 from public.docs d cross join lateral jsonb_each(coalesce(d.data->'tx','{}')) v
    where d.coll='ledger' and v.value->>'l'=r->>'l' and (d.id<>p_doc or v.key<>p_id)
      and (coalesce(v.value->>'k','') not in ('출고','이동입고','이동출고','폐기')
        or (v.value->>'k'='출고' and v.value ? 'unitPrice'
            and nullif(v.value->>'unitPrice','') is null))
  );
  if p_changes ? 'q' then
    if jsonb_typeof(p_changes->'q') is distinct from 'number' then raise exception using errcode='22023',message='수량을 확인하세요.'; end if;
    q:=(p_changes->>'q')::numeric;
    if q<=0 or q>1000000000 or round(q,3)<>q or (lot->>'u'='팩' and trunc(q)<>q) then
      raise exception using errcode='22023',message='수량은 양수·최대 소수 세 자리, 팩은 정수로 입력하세요.';
    end if;
    if r->>'k'='출고' then q:=-q; end if;
  else q:=(r->>'q')::numeric; end if;
  if exists(select 1 from jsonb_each(p_changes) x where x.key in ('d','w','nt','to','pr','m','e','v','o','b')
          and jsonb_typeof(x.value) is distinct from 'string') then
    raise exception using errcode='22023',message='날짜·창고·비고·출고처·용도 형식을 확인하세요.';
  end if;
  new_date:=coalesce(p_changes->>'d',r->>'d');
  new_wh:=coalesce(p_changes->>'w',r->>'w');
  new_note:=coalesce(p_changes->>'nt',r->>'nt','');
  dest:=coalesce(p_changes->>'to',r->>'to','');
  purpose:=coalesce(p_changes->>'pr',r->>'pr','');
  made:=coalesce(p_changes->>'m',lot->>'m','');
  expiry:=coalesce(p_changes->>'e',lot->>'e','');
  vendor:=coalesce(p_changes->>'v',lot->>'v','');
  origin:=coalesce(p_changes->>'o',lot->>'o','');
  brand:=coalesce(p_changes->>'b',lot->>'b','');
  if length(vendor)>300 or length(origin)>300 or length(brand)>300 then
    raise exception using errcode='22023',message='업체·원산지·브랜드는 300자 이내로 입력하세요.';
  end if;
  if (p_changes ? 'v' or p_changes ? 'o' or p_changes ? 'b') then
    if not only_intake then raise exception using errcode='MST04',message='공유 로트의 업체·원산지·브랜드는 건별 수정할 수 없습니다.';end if;
    select d.data->'items'->(lot->>'it') into item from public.docs d
      where d.coll='items' and (d.data->'items') ? (lot->>'it') order by d.id limit 1 for update;
    if item is null or coalesce(item->>'code','')='' or coalesce(item->>'del','false')<>'false' or coalesce(item->>'mergedInto','')<>'' then
      raise exception using errcode='MST04',message='연결된 상품코드를 확인할 수 없어 업체·원산지·브랜드 수정이 제한됩니다.';
    end if;
    vendor_key:=lower(regexp_replace(vendor,'㈜|\(주\)|주식회사|\(유\)|유한회사|농업회사법인|[[:space:]]','','g'));
    item_vendor:=lower(regexp_replace(coalesce(item->>'v',''),'㈜|\(주\)|주식회사|\(유\)|유한회사|농업회사법인|[[:space:]]','','g'));
    brand_key:=lower(regexp_replace(split_part(brand,'/',1),'[[:space:]]','','g'));
    item_brand:=lower(regexp_replace(split_part(coalesce(item->>'b',''),'/',1),'[[:space:]]','','g'));
    if vendor_key='업체미확인' then vendor_key:='';end if;
    if item_vendor='업체미확인' then item_vendor:='';end if;
    if brand_key='브랜드미확인' then brand_key:='';end if;
    if item_brand='브랜드미확인' then item_brand:='';end if;
    -- Same identity rules as itemKey: domestic vendor, imported
    -- origin+brand (vendor when brand unknown), and explicit vendor splits.
    if coalesce(nullif(lot->>'c',''),'M')='M' and coalesce(item->>'c','')='M' and origin<>'' and coalesce(item->>'o','')<>'' then
      if coalesce(item->>'sep','false')='true' then
        if origin<>item->>'o' or brand_key<>item_brand or vendor_key<>item_vendor then raise exception using errcode='MST04',message='업체별 분리 품목의 상품코드와 일치해야 합니다.';end if;
      elsif origin ~ '^[[:space:]]*(국내|국산|한국|대한민국)' and item->>'o' ~ '^[[:space:]]*(국내|국산|한국|대한민국)' then
        if vendor_key<>item_vendor or (vendor_key='' and brand_key<>item_brand) then raise exception using errcode='MST04',message='국내육은 연결된 상품코드의 업체와 일치해야 합니다.';end if;
      elsif origin=item->>'o' and origin !~ '^[[:space:]]*(국내|국산|한국|대한민국)' then
        if brand_key<>item_brand or (brand_key='' and vendor_key<>item_vendor) then raise exception using errcode='MST04',message='수입육은 연결된 상품코드의 원산지·브랜드와 일치해야 합니다.';end if;
      else raise exception using errcode='MST04',message='상품코드 원산지와 일치하지 않습니다.';end if;
    elsif origin<>coalesce(item->>'o','') or vendor<>coalesce(item->>'v','') or brand<>coalesce(item->>'b','') then
      raise exception using errcode='MST04',message='연결된 상품코드의 업체·원산지·브랜드와 일치해야 합니다.';
    end if;
  end if;
  if length(new_note)>1000 or length(dest)>300 or length(purpose)>300 or new_note like '%택배%' or dest like '%택배%' then
    raise exception using errcode='22023',message='비고·출고처·용도 길이와 택배 전표 여부를 확인하세요.';
  end if;
  if r->>'k'='입고' and (p_changes ? 'to' or p_changes ? 'pr') then
    raise exception using errcode='22023',message='출고처·생산용도는 출고 기록만 수정할 수 있습니다.';
  end if;
  if (p_changes ? 'm' or p_changes ? 'e' or (r->>'k'='입고' and new_date<>r->>'d')) and not only_intake then
    raise exception using errcode='MST04',message='다른 전표가 연결된 입고 로트의 입고일·제조일·소비기한은 건별로 바꿀 수 없습니다.';
  end if;
  if new_wh<>r->>'w' and (coalesce(nullif(lot->>'c',''),'M')<>'M' or new_wh not in ('F','R')
      or (r->>'k'='입고' and not only_intake)) then
    raise exception using errcode='MST04',message='공유 입고 로트 또는 원료육이 아닌 품목의 창고는 건별로 바꿀 수 없습니다.';
  end if;
  if new_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or new_date::date::text<>new_date or new_date>today then
    raise exception using errcode='22023',message='작업일은 오늘 이전의 올바른 날짜여야 합니다.';
  end if;
  if left(new_date,7)<>left(r->>'d',7) then
    raise exception using errcode='MST04',message='월을 넘기는 날짜 정정은 전표 취소 후 올바른 월에 다시 등록하세요.';
  end if;
  if exists(select 1 from public.docs where coll='closings' and id>=least(left(r->>'d',7),left(new_date,7))) then
    raise exception using errcode='MST02',message='이미 마감한 기간 또는 이전 기록은 수정할 수 없습니다.';
  end if;
  if r->>'k'='출고' and (new_date<>r->>'d' or new_wh<>r->>'w' or q<>(r->>'q')::numeric)
    and ((lot->>'i')>new_date or (nullif(lot->>'e',''))<new_date) then
    raise exception using errcode='MST05',message='출고일은 입고일 이후 및 소비기한 이내여야 합니다.';
  end if;
  if only_intake and (new_date<>r->>'d' or p_changes ? 'm' or p_changes ? 'e') then
    if (made<>'' and (made !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or made::date::text<>made or made>new_date))
       or (expiry<>'' and (expiry !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or expiry::date::text<>expiry or expiry<new_date))
       or (expiry='' and coalesce(nullif(lot->>'c',''),'M') in ('M','P','S')) then
      raise exception using errcode='MST05',message='제조일은 입고일 이전, 소비기한은 입고일 이후여야 합니다.';
    end if;
  end if;
  stock_changed:=q<>(r->>'q')::numeric or new_wh<>r->>'w' or new_date<>r->>'d';
  -- Prior count adjustments freeze the actual quantity at that date. Changing
  -- an earlier movement would silently invalidate the counted balance.
  if stock_changed and exists(
    select 1 from public.docs d cross join lateral jsonb_each(coalesce(d.data->'tx','{}')) v
    where d.coll='ledger' and v.value->>'l'=r->>'l' and v.value->>'k'='조정'
      and coalesce(v.value->'vd','null') in ('null','false','0','""')
      and v.value->>'d'>=least(r->>'d',new_date)
      and (coalesce(nullif(lot->>'c',''),'M')<>'M' or v.value->>'w' in (r->>'w',new_wh))
  ) then
    raise exception using errcode='MST04',message='이후 실사 조정 내역이 있어 수량·작업일·창고를 바꾸면 실사 재고가 달라집니다.';
  end if;
  next_r:=r; next_lot:=lot;
  if p_changes ? 'unitPrice' then
    if jsonb_typeof(p_changes->'unitPrice') is distinct from 'number' then raise exception using errcode='22023',message='단가를 숫자로 입력하세요.'; end if;
    price:=(p_changes->>'unitPrice')::numeric;
    if price<0 or price>1000000000 or round(price,6)<>price then raise exception using errcode='22023',message='단가는 0 이상, 최대 소수 여섯 자리입니다.'; end if;
    price_changed:=r->'unitPrice' is distinct from to_jsonb(price);
    if price_changed then next_r:=next_r||jsonb_build_object('unitPrice',price); end if;
    if price_source and lot->'p' is distinct from to_jsonb(price) then
      if not (lot ? 'legacyPrice') then next_lot:=next_lot||jsonb_build_object('legacyPrice',lot->'p'); end if;
      next_lot:=next_lot||jsonb_build_object('p',price);
    end if;
  else
    price_changed:=false;
    if coalesce(r->>'unitPrice','') ~ '^[0-9]+([.][0-9]+)?$' then price:=(r->>'unitPrice')::numeric;
    elsif not (r ? 'unitPrice') and lot ? 'legacyPrice' then
      if coalesce(lot->>'legacyPrice','') ~ '^[0-9]+([.][0-9]+)?$' then price:=(lot->>'legacyPrice')::numeric; end if;
    elsif coalesce(lot->>'p','') ~ '^[0-9]+([.][0-9]+)?$' then price:=(lot->>'p')::numeric; end if;
  end if;
  if q<>(r->>'q')::numeric or price_changed then
    if price is null and r->>'amount' is not null then raise exception using errcode='MST04',message='기존 전표 금액과 단가를 확인한 뒤 수정하세요.'; end if;
    amount:=case when price is null then 'null'::jsonb else to_jsonb(round(abs(q)*price,6)) end;
    next_r:=next_r||jsonb_build_object('amount',amount);
  end if;
  -- Update only supplied fields, preserving legacy representations otherwise.
  if q<>(r->>'q')::numeric then next_r:=next_r||jsonb_build_object('q',q);end if;
  if new_date<>r->>'d' then next_r:=next_r||jsonb_build_object('d',new_date);if only_intake then next_lot:=next_lot||jsonb_build_object('i',new_date);end if;end if;
  if new_wh<>r->>'w' then next_r:=next_r||jsonb_build_object('w',new_wh);end if;
  if new_note<>coalesce(r->>'nt','') then next_r:=next_r||jsonb_build_object('nt',new_note);end if;
  if dest<>coalesce(r->>'to','') then next_r:=next_r||jsonb_build_object('to',dest);end if;
  if purpose<>coalesce(r->>'pr','') then next_r:=next_r||jsonb_build_object('pr',purpose);end if;
  if made<>coalesce(lot->>'m','') then next_lot:=next_lot||jsonb_build_object('m',made);end if;
  if expiry<>coalesce(lot->>'e','') then next_lot:=next_lot||jsonb_build_object('e',expiry);end if;
  if vendor<>coalesce(lot->>'v','') then next_lot:=next_lot||jsonb_build_object('v',vendor);end if;
  if origin<>coalesce(lot->>'o','') then next_lot:=next_lot||jsonb_build_object('o',origin);end if;
  if brand<>coalesce(lot->>'b','') then next_lot:=next_lot||jsonb_build_object('b',brand);end if;
  lot_changed:=next_lot is distinct from lot;
  if next_r=r and not lot_changed then return jsonb_build_object('saved',true,'unchanged',true);end if;
  old_fields:=jsonb_build_object('q',r->'q','d',r->'d','w',r->'w','nt',coalesce(r->>'nt',''),'to',coalesce(r->>'to',''),'pr',coalesce(r->>'pr',''),'unitPrice',r->'unitPrice','amount',r->'amount','i',lot->'i','m',lot->'m','e',lot->'e','p',lot->'p','v',lot->'v','o',lot->'o','b',lot->'b');
  new_fields:=jsonb_build_object('q',next_r->'q','d',next_r->'d','w',next_r->'w','nt',coalesce(next_r->>'nt',''),'to',coalesce(next_r->>'to',''),'pr',coalesce(next_r->>'pr',''),'unitPrice',next_r->'unitPrice','amount',next_r->'amount','i',next_lot->'i','m',next_lot->'m','e',next_lot->'e','p',next_lot->'p','v',next_lot->'v','o',next_lot->'o','b',next_lot->'b');
  hist:=coalesce(r->'editHistory','[]');
  if jsonb_typeof(hist)<>'array' then raise exception using errcode='MST04',message='기존 수정 이력 형식을 확인하세요.';end if;
  ev:=jsonb_build_object('by',auth.uid(),'at',now(),'reason',trim(p_reason),'before',old_fields,'after',new_fields);
  next_r:=next_r||jsonb_build_object('editHistory',hist||jsonb_build_array(ev));
  -- When correcting an exclusive receipt to an earlier date, establish its
  -- earlier lot intake first; for a later date, move the ledger first. Both
  -- writes roll back together if any inventory/date/period trigger rejects.
  if lot_changed and coalesce(next_lot->>'i','')<coalesce(lot->>'i','') then
    update public.docs d set data=jsonb_set(d.data,array['lots',r->>'l'],next_lot,false),updated_at=now(),updated_by=auth.uid()
      where d.coll='lots' and d.id=lot_doc and d.data->'lots'->(r->>'l')=p_lot_expected;
    if not found then raise exception using errcode='MST04',message='로트 정보가 변경되었습니다.';end if;
  end if;
  update public.docs d set data=jsonb_set(d.data,array['tx',p_id],next_r,false),updated_at=now(),updated_by=auth.uid()
    where d.coll='ledger' and d.id=p_doc and d.data->'tx'->p_id=p_expected;
  if not found then raise exception using errcode='MST04',message='다른 곳에서 기록이 변경되었습니다.';end if;
  if lot_changed and not (coalesce(next_lot->>'i','')<coalesce(lot->>'i','')) then
    update public.docs d set data=jsonb_set(d.data,array['lots',r->>'l'],next_lot,false),updated_at=now(),updated_by=auth.uid()
      where d.coll='lots' and d.id=lot_doc and d.data->'lots'->(r->>'l')=p_lot_expected;
    if not found then raise exception using errcode='MST04',message='로트 정보가 변경되었습니다.';end if;
  end if;
  return jsonb_build_object('saved',true,'row',next_r,'lot',next_lot,'lotDoc',lot_doc);
end;
$$;
revoke all on function public.erp_edit_ledger_record_details(text,text,jsonb,jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.erp_edit_ledger_record_details(text,text,jsonb,jsonb,jsonb,text) to authenticated;

