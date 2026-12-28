-- 1) 재고를 지운 뒤 같은 엑셀을 다시 올리면 등록되게 합니다.
-- 엑셀 요청(excel-...)은 요청 기록이 아니라 실제 전표(importRequest)가 남아 있는지로 중복을 판단합니다.
-- 다른 사용자가 같은 파일을 동시에 올려도 한 번만 등록됩니다. 그 밖의 요청은 기존 방식 그대로입니다.
create or replace function public.erp_commit_inventory(p_request text, p_patches jsonb) returns jsonb
language plpgsql set search_path = pg_catalog as $$
declare
  part record;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  if p_request is null or length(p_request) not between 20 and 80
     or coalesce(jsonb_typeof(p_patches),'') <> 'array' or jsonb_array_length(p_patches) = 0 then
    raise exception using errcode='22023',message='등록 요청이 올바르지 않습니다.';
  end if;
  if p_request like 'excel-%' then
    perform pg_advisory_xact_lock(hashtextextended(p_request,0));
    if exists (
      select 1 from public.docs d cross join lateral jsonb_each(coalesce(d.data->'tx','{}')) r
      where d.coll='ledger' and r.value->>'importRequest'=p_request
    ) then
      return jsonb_build_object('saved',true,'replayed',true);
    end if;
    insert into public.erp_inventory_requests(request_id) values (p_request) on conflict do nothing;
  else
    insert into public.erp_inventory_requests(request_id) values (p_request) on conflict do nothing;
    if not found then return jsonb_build_object('saved',true,'replayed',true); end if;
  end if;

  for part in
    select j->>'coll' as coll,j->>'id' as id,j->'patch' as patch
    from jsonb_array_elements(p_patches) j
    order by case when j->>'coll'='lots' then 0 else 1 end, j->>'id'
  loop
    if part.coll is null or part.coll not in ('lots','ledger') or coalesce(part.id,'')=''
       or coalesce(jsonb_typeof(part.patch),'') <> 'object'
       or coalesce(jsonb_typeof(part.patch->(case when part.coll='lots' then 'lots' else 'tx' end)),'') <> 'object' then
      raise exception using errcode='22023',message='등록 대상이 올바르지 않습니다.';
    end if;
    update public.docs set data=public.jsonb_deep_merge(data,part.patch),updated_at=now(),updated_by=auth.uid()
    where coll=part.coll and id=part.id;
    if not found then
      insert into public.docs as d(coll,id,data,updated_at,updated_by)
      values(part.coll,part.id,part.patch,now(),auth.uid())
      on conflict(coll,id) do update set
        data=public.jsonb_deep_merge(d.data,excluded.data),updated_at=now(),updated_by=auth.uid();
    end if;
  end loop;
  return jsonb_build_object('saved',true,'replayed',false);
end;
$$;

-- 2) 자료 등록 잠금. locked=true 이면 재고·전표·품목·거래처·마감의 등록과 수정을 모두 막습니다(캘린더 제외).
--    잠금:   update public.erp_write_lock set locked=true,  changed_at=now() where id=1;
--    풀기:   update public.erp_write_lock set locked=false, changed_at=now() where id=1;
create table if not exists public.erp_write_lock(
  id smallint primary key default 1 check (id=1),
  locked boolean not null default false,
  changed_at timestamptz not null default now()
);
insert into public.erp_write_lock(id) values(1) on conflict do nothing;
alter table public.erp_write_lock enable row level security;
revoke all on public.erp_write_lock from public, anon, authenticated;
grant select on public.erp_write_lock to authenticated;
drop policy if exists "write lock: approved read" on public.erp_write_lock;
create policy "write lock: approved read" on public.erp_write_lock for select to authenticated using (public.is_approved());

create or replace function public.erp_check_write_lock() returns trigger
language plpgsql volatile security definer set search_path = pg_catalog as $$
begin
  if exists (select 1 from public.erp_write_lock where id=1 and locked) then
    raise exception using errcode='MST04', message='자료 등록이 잠겨 있어 저장하지 않았습니다. 잠금을 푼 뒤 다시 등록하세요.';
  end if;
  return new;
end;
$$;
revoke all on function public.erp_check_write_lock() from public, anon, authenticated;
drop trigger if exists aa_erp_check_write_lock on public.docs;
create trigger aa_erp_check_write_lock before insert or update on public.docs
for each row execute function public.erp_check_write_lock();
