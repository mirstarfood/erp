-- Edit only a single ordinary inventory movement. Existing stock/period/date
-- triggers are authoritative; the CAS predicate prevents silent stale edits.
-- No existing data is changed by installing this function.
create or replace function public.erp_edit_ledger_record(
  p_doc text, p_id text, p_expected jsonb, p_quantity numeric, p_note text, p_reason text
) returns jsonb
language plpgsql security invoker set search_path=pg_catalog as $$
declare
  r jsonb;
  lot jsonb;
  q numeric;
  price numeric;
  next_amount jsonb;
  ev jsonb;
  next_r jsonb;
  history jsonb;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  if coalesce(p_doc,'')='' or coalesce(p_id,'')='' or jsonb_typeof(p_expected) is distinct from 'object'
     or p_quantity is null or p_quantity::text in ('NaN','Infinity','-Infinity') or p_quantity<=0
     or p_quantity>1000000000 or round(p_quantity,3)<>p_quantity
     or p_note is null or length(p_note)>1000 or length(trim(coalesce(p_reason,''))) not between 1 and 300 then
    raise exception using errcode='22023',message='수량, 비고, 수정 사유를 확인하세요.';
  end if;
  select d.data->'tx'->p_id into r from public.docs d where d.coll='ledger' and d.id=p_doc;
  if r is null or r is distinct from p_expected then
    raise exception using errcode='MST04',message='다른 곳에서 기록이 변경되었습니다. 새로고침 후 다시 확인하세요.';
  end if;
  if coalesce(r->>'k','') not in ('입고','출고') or coalesce(r->'vd','null') not in ('null','false','0','""')
     or coalesce(r->>'lk','')<>'' or coalesce(r->>'to','') like '%택배%' or coalesce(r->>'nt','') like '%택배%'
     or coalesce(r->>'q','') !~ '^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$'
     or (r->>'q')::numeric=0 or (r->>'k'='입고') is distinct from ((r->>'q')::numeric>0) then
    raise exception using errcode='MST04',message='일반 입고·출고만 수정할 수 있습니다. 택배·연결 이동·취소 기록은 별도 확인하세요.';
  end if;
  select d.data->'lots'->(r->>'l') into lot from public.docs d
   where d.coll='lots' and (d.data->'lots') ? (r->>'l') order by d.id limit 1;
  if lot is null or coalesce(r->>'w','') not in ('F','R','A') then
    raise exception using errcode='MST04',message='로트와 보관 위치를 확인하세요.';
  end if;
  if lot->>'u'='팩' and trunc(p_quantity)<>p_quantity then
    raise exception using errcode='22023',message='팩 수량은 정수로 입력하세요.';
  end if;
  q:=case when r->>'k'='입고' then p_quantity else -p_quantity end;
  if q=(r->>'q')::numeric and p_note=coalesce(r->>'nt','') then return jsonb_build_object('saved',true,'unchanged',true); end if;
  if coalesce(r->>'unitPrice','') ~ '^[0-9]+([.][0-9]+)?$' then price:=(r->>'unitPrice')::numeric; end if;
  if q=(r->>'q')::numeric then next_amount:=r->'amount';
  elsif price is not null then next_amount:=to_jsonb(round(abs(q)*price,6));
  elsif r->>'amount' is not null then
    raise exception using errcode='MST04',message='전표 금액과 단가를 확인한 뒤 수정하세요.';
  else next_amount:='null'::jsonb;end if;
  if p_note like '%택배%' then raise exception using errcode='22023',message='택배 전표는 별도 확인하세요.'; end if;
  ev:=jsonb_build_object('by',auth.uid(),'at',now(),'reason',trim(p_reason),
    'before',jsonb_build_object('q',r->'q','nt',coalesce(r->>'nt',''),'amount',r->'amount'),
    'after',jsonb_build_object('q',q,'nt',p_note,'amount',next_amount));
  history:=coalesce(r->'editHistory','[]');
  if jsonb_typeof(history)<>'array' then raise exception using errcode='MST04',message='기존 수정 이력 형식이 올바르지 않습니다.'; end if;
  next_r:=r||jsonb_build_object('q',q,'nt',p_note,'amount',next_amount,'editHistory',history||jsonb_build_array(ev));
  update public.docs d
    set data=jsonb_set(d.data,array['tx',p_id],next_r,false),updated_at=now(),updated_by=auth.uid()
    where d.coll='ledger' and d.id=p_doc and d.data->'tx'->p_id=p_expected;
  if not found then raise exception using errcode='MST04',message='다른 곳에서 기록이 변경되었습니다. 새로고침 후 다시 확인하세요.'; end if;
  return jsonb_build_object('saved',true,'row',next_r);
end;
$$;
revoke all on function public.erp_edit_ledger_record(text,text,jsonb,numeric,text,text) from public,anon,authenticated;
grant execute on function public.erp_edit_ledger_record(text,text,jsonb,numeric,text,text) to authenticated;
