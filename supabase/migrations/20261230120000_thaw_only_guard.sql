-- Prevent new reverse movements even from a previously opened client.
-- Existing recorded ledger keys remain unchanged; their cancellation/history stays supported.
create or replace function public.erp_require_thaw_only()
returns trigger language plpgsql set search_path = pg_catalog as $$
declare
  prior jsonb := '{}'::jsonb;
  r record;
  prev jsonb;
  k text;
  w text;
begin
  if new.coll <> 'ledger' then return new; end if;
  if tg_op = 'UPDATE' then prior := coalesce(old.data->'tx','{}'::jsonb); end if;
  for r in select key, value from jsonb_each(coalesce(new.data->'tx','{}'::jsonb)) loop
    prev := prior->r.key;
    if r.value is not distinct from prev then continue; end if;
    -- An archived reverse pair may only be voided through the existing paired cancellation path.
    if prev->>'k' in ('이동출고','이동입고')
      and not (coalesce(prev->>'dir', case when prev->>'k'='이동출고' and prev->>'w'='F' or prev->>'k'='이동입고' and prev->>'w'='R' then 'FR' else 'RF' end) = 'FR'
        and ((prev->>'k'='이동출고' and prev->>'w'='F') or (prev->>'k'='이동입고' and prev->>'w'='R'))) then
      if (prev - 'vd') = (r.value - 'vd') then continue; end if;
      raise exception using errcode='MST04',message='이전 이동 기록은 수정을 할 수 없습니다. 기존 취소 기능으로만 처리하세요.';
    end if;
    k := r.value->>'k'; w := r.value->>'w';
    if k is null or k not in ('이동출고','이동입고') then continue; end if;
    if coalesce(r.value->>'dir',case k when '이동출고' then case w when 'F' then 'FR' else 'RF' end else case w when 'R' then 'FR' else 'RF' end end) = 'FR'
      and ((k='이동출고' and w='F') or (k='이동입고' and w='R')) then continue; end if;
    raise exception using errcode='MST04',message='해동(냉동고→냉장고)만 등록할 수 있습니다.';
  end loop;
  return new;
end;
$$;
revoke all on function public.erp_require_thaw_only() from public, anon, authenticated;
drop trigger if exists ab_erp_require_thaw_only on public.docs;
create trigger ab_erp_require_thaw_only before insert or update of data on public.docs
for each row when (new.coll = 'ledger') execute function public.erp_require_thaw_only();
