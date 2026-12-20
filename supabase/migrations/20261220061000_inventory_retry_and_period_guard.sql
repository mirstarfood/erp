-- One client submission is one transaction across lots and ledger.
-- The request key remains usable after an interrupted response.
create table public.erp_inventory_requests (
  owner_id uuid not null default auth.uid(),
  request_id text not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, request_id)
);
alter table public.erp_inventory_requests enable row level security;
revoke all on public.erp_inventory_requests from public, anon, authenticated;
grant select, insert on public.erp_inventory_requests to authenticated;
create policy inventory_requests_own_read on public.erp_inventory_requests
  for select to authenticated using (owner_id = (select auth.uid()));
create policy inventory_requests_own_insert on public.erp_inventory_requests
  for insert to authenticated with check (owner_id = (select auth.uid()));

create function public.erp_commit_inventory(p_request text, p_patches jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog
as $$
declare
  part record;
begin
  if auth.uid() is null then raise insufficient_privilege; end if;
  if p_request is null or length(p_request) not between 20 and 80
     or coalesce(jsonb_typeof(p_patches),'') <> 'array' or jsonb_array_length(p_patches) = 0 then
    raise exception using errcode='22023',message='등록 요청이 올바르지 않습니다.';
  end if;
  insert into public.erp_inventory_requests(request_id) values (p_request) on conflict do nothing;
  if not found then return jsonb_build_object('saved',true,'replayed',true); end if;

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
revoke all on function public.erp_commit_inventory(text,jsonb) from public, anon, authenticated;
grant execute on function public.erp_commit_inventory(text,jsonb) to authenticated;

-- Closing a period uses the same serialization gate as ledger commits.
create function public.erp_gate_period_change()
returns trigger language plpgsql volatile security definer set search_path=pg_catalog
as $$
begin
  if (tg_op <> 'DELETE' and new.coll='closings') or (tg_op <> 'INSERT' and old.coll='closings') then
    update public.erp_ledger_write_gate set revision=revision+1 where id=1;
    if not found then raise exception '재고 검증을 잠시 사용할 수 없습니다.'; end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.erp_gate_period_change() from public, anon, authenticated;
create trigger erp_gate_period_change before insert or update of data or delete on public.docs
for each row execute function public.erp_gate_period_change();

create function public.erp_check_ledger_period()
returns trigger language plpgsql volatile security definer set search_path=pg_catalog
as $$
declare
  previous_tx jsonb := '{}'::jsonb;
  period text;
begin
  if tg_op='UPDATE' then previous_tx := coalesce(old.data->'tx','{}'); end if;
  -- PostgreSQL runs same-kind triggers by name. The existing stock trigger
  -- takes the shared gate first; this check sees a period closed before it.
  select d.id into period
  from jsonb_each(previous_tx) a
  full join jsonb_each(coalesce(new.data->'tx','{}')) b using(key)
  join public.docs d on d.coll='closings'
    and d.id in (left(a.value->>'d',7),left(b.value->>'d',7))
  where a.value is distinct from b.value
  limit 1;
  if found then
    raise exception using errcode='MST02',
      message=format('%s은 마감된 달입니다. 저장하지 않았습니다.',period);
  end if;
  return new;
end;
$$;
revoke all on function public.erp_check_ledger_period() from public, anon, authenticated;
create trigger zz_erp_check_ledger_period before insert or update of data on public.docs
for each row when(new.coll='ledger') execute function public.erp_check_ledger_period();
