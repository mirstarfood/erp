-- MirstarFood ERP: accounts with admin approval, and the inventory document store

-- 1) Accounts ------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  name text not null default '',
  role text not null default 'staff' check (role in ('admin','staff')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid
);
alter table public.profiles enable row level security;

create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = auth.uid() and status = 'approved');
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.profiles where id = auth.uid() and status = 'approved' and role = 'admin');
$$;

-- every new sign-up gets a profile; the very first account becomes the approved admin
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare first_user boolean;
begin
  perform pg_advisory_xact_lock(424242);
  select not exists(select 1 from public.profiles) into first_user;
  insert into public.profiles(id, email, name, role, status, approved_at)
  values (
    new.id, new.email,
    coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1)),
    case when first_user then 'admin' else 'staff' end,
    case when first_user then 'approved' else 'pending' end,
    case when first_user then now() else null end
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "profiles: approved users read all" on public.profiles
  for select to authenticated using (public.is_approved());

-- admin actions go through checked functions, never direct table writes
create or replace function public.admin_set_user(p_user uuid, p_status text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'cannot change own account' using errcode = '42501'; end if;
  if p_status not in ('pending','approved','rejected') or p_role not in ('admin','staff') then
    raise exception 'invalid value' using errcode = '22023';
  end if;
  update public.profiles
     set status = p_status,
         role = p_role,
         approved_at = case when p_status = 'approved' then coalesce(approved_at, now()) else approved_at end,
         approved_by = case when p_status = 'approved' then auth.uid() else approved_by end
   where id = p_user;
end $$;

create or replace function public.admin_reset_password(p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'password too short' using errcode = '22023'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         updated_at = now()
   where id = p_user;
end $$;

-- 2) Inventory documents ---------------------------------------------------
-- Same shape the inventory app already uses: collections of documents, each a JSON map of records.
create table public.docs (
  coll text not null check (coll in ('lots','ledger','closings','items','partners')),
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (coll, id)
);
alter table public.docs enable row level security;

create policy "docs: approved read" on public.docs
  for select to authenticated using (public.is_approved());
create policy "docs: approved insert" on public.docs
  for insert to authenticated with check (public.is_approved());
create policy "docs: approved update" on public.docs
  for update to authenticated using (public.is_approved()) with check (public.is_approved());
create policy "docs: admin delete" on public.docs
  for delete to authenticated using (public.is_admin());

-- objects merge key by key; anything else replaces (null included)
create or replace function public.jsonb_deep_merge(a jsonb, b jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(a) = 'object' and jsonb_typeof(b) = 'object' then (
      select coalesce(jsonb_object_agg(k,
        case when a ? k and b ? k then public.jsonb_deep_merge(a -> k, b -> k)
             when b ? k then b -> k
             else a -> k end), '{}'::jsonb)
      from (select jsonb_object_keys(a) as k union select jsonb_object_keys(b)) s)
    else b
  end;
$$;

-- partial update of one document, done in the database so two people saving at once don't overwrite each other
create or replace function public.doc_merge(p_coll text, p_id text, p_patch jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  update public.docs
     set data = public.jsonb_deep_merge(data, p_patch), updated_at = now(), updated_by = auth.uid()
   where coll = p_coll and id = p_id;
  if not found then raise exception 'document not found' using errcode = 'P0002'; end if;
end $$;

-- 3) Access ----------------------------------------------------------------
revoke all on public.profiles, public.docs from anon;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.docs to authenticated;

revoke execute on function public.admin_set_user(uuid, text, text), public.admin_reset_password(uuid, text),
  public.doc_merge(text, text, jsonb), public.is_admin(), public.is_approved() from public, anon;
grant execute on function public.admin_set_user(uuid, text, text), public.admin_reset_password(uuid, text),
  public.doc_merge(text, text, jsonb), public.is_admin(), public.is_approved() to authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- live updates for other people's changes
alter publication supabase_realtime add table public.docs;
