-- 2026-12-25: 회원가입은 관리자 승인 없이 바로 사용합니다.
-- 2026-12-24 마이그레이션(approval_closing_category_guards)에서 새 계정을 'pending'으로 넣던 것과
-- profiles.status 기본값 'pending'을 되돌립니다. 월 마감·원료육 분류 가드(그 파일의 2·3번)는 그대로 둡니다.
-- 맨 처음 만든 계정이 관리자가 되는 규칙은 그대로 유지합니다.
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
    'approved',
    now()
  );
  return new;
end $$;
alter table public.profiles alter column status set default 'approved';
revoke all on function public.handle_new_user() from public, anon, authenticated;
