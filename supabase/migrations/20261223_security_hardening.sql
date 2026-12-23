-- ============================================================
-- Security hardening — 23 Dec 2026
--
-- Run once on the existing database: Supabase → SQL Editor → New query.
-- Safe to re-run. It changes rules only; no attendee data is touched.
--
-- What it fixes:
--   1. Sign-up could choose its own role (e.g. system_admin) through the
--      public API. New accounts are now always registerers.
--   2. Policies on `profiles` queried `profiles` itself, which Postgres
--      rejects as infinite recursion. Role checks now go through a helper.
--   3. Any signed-in account could read and edit every attendee. Registerers
--      now see and edit only the records they captured.
--   4. The unused `attendees_export` view exposed every attendee to anyone
--      holding the public anon key, without signing in. It is dropped.
--   5. Fee waivers ("Admin Only" on the form) and check-ins are now enforced
--      in the database, not only hidden in the UI.
--   6. Admins could not create or activate conventions under RLS.
-- ============================================================

-- ─── 1. Role helper ──────────────────────────────────────────
-- Reads the caller's role without going through RLS on profiles,
-- so policies can use it without recursing.
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;

-- ─── 2. New accounts are always registerers ──────────────────
-- Only a system admin can promote someone, from User Management.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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

-- ─── 3. Profiles ─────────────────────────────────────────────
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

-- ─── 4. Conventions ──────────────────────────────────────────
drop policy if exists "admins can insert conventions" on public.conventions;
drop policy if exists "admins can update conventions" on public.conventions;

create policy "admins can insert conventions"
  on public.conventions for insert to authenticated
  with check (public.current_user_role() = 'system_admin');

create policy "admins can update conventions"
  on public.conventions for update to authenticated
  using (public.current_user_role() = 'system_admin')
  with check (public.current_user_role() = 'system_admin');

-- ─── 5. Lookups ──────────────────────────────────────────────
drop policy if exists "admins can insert lookups" on public.lookups;
drop policy if exists "admins can delete lookups" on public.lookups;

create policy "admins can insert lookups"
  on public.lookups for insert to authenticated
  with check (public.current_user_role() = 'system_admin');

create policy "admins can delete lookups"
  on public.lookups for delete to authenticated
  using (public.current_user_role() = 'system_admin');

-- ─── 6. Attendees ────────────────────────────────────────────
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

-- ─── 7. Remove the public export view ────────────────────────
-- The app's CSV export reads the attendees table directly; this view was
-- unused, and views bypass RLS, so it leaked every attendee to the anon key.
drop view if exists public.attendees_export;

-- ─── After running: check these two ──────────────────────────
-- 1. Every policy on these tables should be one created above. Any other
--    policy (e.g. one added in the dashboard) still applies and may re-open
--    access — delete it.
--      select tablename, policyname, cmd from pg_policies
--      where schemaname = 'public' order by tablename, policyname;
--
-- 2. Anyone could make themselves an admin until now. Check that every
--    account below should really have its role:
--      select p.full_name, u.email, p.role, u.created_at
--      from public.profiles p join auth.users u on u.id = p.id
--      where p.role <> 'registerer' order by u.created_at;
