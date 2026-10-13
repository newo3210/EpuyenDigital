-- Operator usernames (design D16, spec operator-auth): lowercase handle used for login,
-- mapped server-side to a synthetic non-deliverable auth email. Set only by trusted roles.

-- ---------------------------------------------------------------------------
-- Column - backfill any pre-existing local rows, then enforce not null + pattern
-- ---------------------------------------------------------------------------
alter table public.profiles add column username text;

update public.profiles
set username = 'user-' || left(replace(id::text, '-', ''), 12)
where username is null;

alter table public.profiles
  alter column username set not null,
  add constraint profiles_username_format
    check (username ~ '^[a-z0-9][a-z0-9._-]{2,29}$');

create unique index profiles_username_lower_key on public.profiles (lower(username));

-- ---------------------------------------------------------------------------
-- Profiles guard - id, created_at and username are immutable for every API caller
-- ---------------------------------------------------------------------------
create or replace function public.profiles_guard_privileged_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Service role, migrations and seeds run as other database roles and are trusted.
  if current_user <> 'authenticated' then
    return new;
  end if;

  if (new.id, new.created_at) is distinct from (old.id, old.created_at) then
    raise exception 'forbidden_column'
      using errcode = 'P0001',
            hint = 'id and created_at cannot be changed.';
  end if;

  if new.username is distinct from old.username then
    raise exception 'forbidden_column'
      using errcode = 'P0001',
            hint = 'username can only be set by the service role.';
  end if;

  if (new.role, new.org_id, new.is_active) is distinct from (old.role, old.org_id, old.is_active)
     and public.current_user_role() is distinct from 'admin' then
    raise exception 'forbidden_column'
      using errcode = 'P0001',
            hint = 'Only admins can change role, org_id or is_active.';
  end if;

  return new;
end;
$$;

revoke execute on function public.profiles_guard_privileged_columns() from public, anon, authenticated;
