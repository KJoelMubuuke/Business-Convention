-- ============================================================
-- 12th Business Convention 2026 — Supabase Schema
-- Run this entire file in: Supabase → SQL Editor → New query
-- ============================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ─── PROFILES ────────────────────────────────────────────────
-- Mirrors auth.users; populated by the trigger below.
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  role        text not null default 'registerer' check (role in ('system_admin', 'supervisor', 'registerer')),
  created_at  timestamptz not null default now()
);

-- Auto-create a profile row whenever a new auth user is added.
-- New accounts are always registerers: the role must never come from sign-up
-- metadata, which anyone can set through the public API.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), new.email),
    'registerer'
  );
  return new;
end;
$$;

-- The caller's role, read without going through RLS on profiles so that
-- policies can use it without recursing.
create or replace function public.current_user_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ─── CONVENTIONS ─────────────────────────────────────────────
create table if not exists public.conventions (
  id              uuid primary key default gen_random_uuid(),
  year            int  not null unique,
  title           text not null,
  fee_resident    int  not null default 40000,
  fee_non_resident int not null default 30000,
  is_active       boolean not null default false,
  created_at      timestamptz not null default now()
);

-- Ensure only one convention is active at a time
create unique index if not exists one_active_convention
  on public.conventions (is_active)
  where is_active = true;

-- Insert the current convention
insert into public.conventions (year, title, fee_resident, fee_non_resident, is_active)
values (2026, '12th Business Convention 2026', 40000, 30000, true)
on conflict (year) do nothing;

-- ─── LOOKUPS ─────────────────────────────────────────────────
-- Stores districts, churches, and occupations for autocomplete
create table if not exists public.lookups (
  id         uuid primary key default gen_random_uuid(),
  category   text not null check (category in ('district', 'church', 'occupation')),
  value      text not null,
  created_at timestamptz not null default now(),
  unique (category, value)
);

-- ─── ATTENDEES ───────────────────────────────────────────────
create table if not exists public.attendees (
  id              uuid primary key default gen_random_uuid(),
  convention_id   uuid not null references public.conventions(id) on delete restrict,
  full_name       text not null,
  gender          text not null check (gender in ('Male', 'Female')),
  occupation      text not null,
  district        text not null,
  church          text not null,
  residency       text not null check (residency in ('Resident', 'Non-Resident')),
  amount_paid     int  not null default 0,
  payment_method  text not null check (payment_method in ('Cash', 'MoMo', 'Waived')),
  phone           text,
  notes           text,
  checked_in_at   timestamptz,
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Auto-update the updated_at column
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists attendees_updated_at on public.attendees;
create trigger attendees_updated_at
  before update on public.attendees
  for each row execute procedure public.set_updated_at();

-- Indexes for common query patterns
create index if not exists attendees_convention_id on public.attendees(convention_id);
create index if not exists attendees_full_name     on public.attendees(lower(full_name));
create index if not exists attendees_church        on public.attendees(church);
create index if not exists attendees_district      on public.attendees(district);

-- ─── ROW LEVEL SECURITY ──────────────────────────────────────
alter table public.profiles    enable row level security;
alter table public.conventions enable row level security;
alter table public.lookups     enable row level security;
alter table public.attendees   enable row level security;

-- ─── Profiles ─────────────────────────────────────────────
-- No insert/update/delete policies on purpose: roles change only through
-- the server (service role key) after it has checked the caller is an admin.
drop policy if exists "users can read own profile"       on public.profiles;
drop policy if exists "admins can read all profiles"     on public.profiles;
drop policy if exists "management can read all profiles" on public.profiles;

create policy "users can read own profile"
  on public.profiles for select to authenticated
  using (id = auth.uid());

create policy "management can read all profiles"
  on public.profiles for select to authenticated
  using (public.current_user_role() in ('system_admin', 'supervisor'));

-- ─── Conventions ──────────────────────────────────────────
drop policy if exists "authenticated can read conventions" on public.conventions;
create policy "authenticated can read conventions"
  on public.conventions for select to authenticated using (true);

drop policy if exists "admins can insert conventions" on public.conventions;
drop policy if exists "admins can update conventions" on public.conventions;

create policy "admins can insert conventions"
  on public.conventions for insert to authenticated
  with check (public.current_user_role() = 'system_admin');

create policy "admins can update conventions"
  on public.conventions for update to authenticated
  using (public.current_user_role() = 'system_admin')
  with check (public.current_user_role() = 'system_admin');

-- ─── Lookups ──────────────────────────────────────────────
drop policy if exists "authenticated can read lookups" on public.lookups;
create policy "authenticated can read lookups"
  on public.lookups for select to authenticated using (true);

drop policy if exists "admins can insert lookups" on public.lookups;
drop policy if exists "admins can delete lookups" on public.lookups;

create policy "admins can insert lookups"
  on public.lookups for insert to authenticated
  with check (public.current_user_role() = 'system_admin');

create policy "admins can delete lookups"
  on public.lookups for delete to authenticated
  using (public.current_user_role() = 'system_admin');

-- ─── Attendees ────────────────────────────────────────────
drop policy if exists "authenticated can read attendees"   on public.attendees;
drop policy if exists "authenticated can insert attendees" on public.attendees;
drop policy if exists "authenticated can update attendees" on public.attendees;
drop policy if exists "admins can delete attendees"        on public.attendees;
drop policy if exists "staff can read attendees"           on public.attendees;
drop policy if exists "staff can insert own attendees"     on public.attendees;
drop policy if exists "staff can update attendees"         on public.attendees;

-- Supervisors and admins see everyone; registerers see what they captured.
create policy "staff can read attendees"
  on public.attendees for select to authenticated
  using (
    public.current_user_role() in ('system_admin', 'supervisor')
    or created_by = auth.uid()
  );

-- Records are always stamped with the person who captured them.
create policy "staff can insert own attendees"
  on public.attendees for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.current_user_role() is not null
  );

create policy "staff can update attendees"
  on public.attendees for update to authenticated
  using (
    public.current_user_role() in ('system_admin', 'supervisor')
    or created_by = auth.uid()
  )
  with check (
    public.current_user_role() in ('system_admin', 'supervisor')
    or created_by = auth.uid()
  );

create policy "admins can delete attendees"
  on public.attendees for delete to authenticated
  using (public.current_user_role() = 'system_admin');

-- Column rules that policies cannot express:
--   • only a system admin can mark a fee Waived, and a waived fee is UGX 0;
--   • only supervisors and admins can set the check-in time.
create or replace function public.guard_attendee_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r text := coalesce(public.current_user_role(), '');
  old_checked_in timestamptz := case when tg_op = 'UPDATE' then old.checked_in_at end;
  old_method text := case when tg_op = 'UPDATE' then old.payment_method end;
begin
  -- SQL editor and server-side service-role scripts have no auth.uid().
  if auth.uid() is null then
    return new;
  end if;

  if new.payment_method = 'Waived' then
    new.amount_paid := 0;
    if r <> 'system_admin' and old_method is distinct from 'Waived' then
      raise exception 'Only a system admin can waive the fee.';
    end if;
  end if;

  if r not in ('system_admin', 'supervisor')
     and new.checked_in_at is distinct from old_checked_in then
    raise exception 'Only supervisors and admins can check attendees in.';
  end if;

  return new;
end;
$$;

drop trigger if exists attendees_guard on public.attendees;
create trigger attendees_guard
  before insert or update on public.attendees
  for each row execute procedure public.guard_attendee_changes();

-- Duplicate check for the registration form. Registerers can no longer read
-- other people's records, so this answers "is this person already
-- registered?" without exposing the record itself.
create or replace function public.attendee_exists(
  p_full_name text,
  p_church text,
  p_convention_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.attendees
    where convention_id = p_convention_id
      and full_name = p_full_name
      and church = p_church
  )
$$;

revoke execute on function public.attendee_exists(text, text, uuid) from public, anon;
grant  execute on function public.attendee_exists(text, text, uuid) to authenticated;

-- Indexes for the registerer filter, the policies above and the duplicate check.
create index if not exists attendees_created_by on public.attendees(created_by);
create index if not exists attendees_dup_check  on public.attendees(convention_id, full_name, church);
