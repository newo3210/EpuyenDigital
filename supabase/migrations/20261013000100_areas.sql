-- Municipal areas (design D3, spec areas-membership): areas per organization, operator
-- memberships, citizen-to-area links, and the RLS helpers every area-scoped policy uses.

-- ---------------------------------------------------------------------------
-- Areas - one row per municipal area; slug unique per organization
-- ---------------------------------------------------------------------------
create table public.areas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  slug text not null check (slug ~ '^[a-z0-9-]{2,40}$'),
  description text check (description is null or char_length(description) <= 500),
  color text check (color is null or color ~ '^#[0-9a-f]{6}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint areas_org_slug_key unique (org_id, slug),
  constraint areas_id_org_key unique (id, org_id)
);

create trigger areas_set_updated_at
  before update on public.areas
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Area members - operators per area with an optional lead flag
-- ---------------------------------------------------------------------------
create table public.area_members (
  area_id uuid not null references public.areas (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  is_lead boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (area_id, user_id)
);

create index area_members_user_idx on public.area_members (user_id);

-- ---------------------------------------------------------------------------
-- Citizen areas - links an org-wide citizen to every area whose line they used
-- ---------------------------------------------------------------------------
create table public.citizen_areas (
  citizen_id uuid not null references public.citizens (id) on delete cascade,
  area_id uuid not null,
  org_id uuid not null references public.organizations (id) on delete cascade,
  first_seen_at timestamptz not null default now(),
  primary key (citizen_id, area_id),
  constraint citizen_areas_area_org_fkey foreign key (area_id, org_id)
    references public.areas (id, org_id) on delete cascade
);

create index citizen_areas_area_idx on public.citizen_areas (area_id);

-- ---------------------------------------------------------------------------
-- Membership guard - members must be active profiles of the area's organization
-- ---------------------------------------------------------------------------
create function public.area_members_guard_org()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_area_org uuid;
  v_profile_org uuid;
  v_profile_active boolean;
begin
  select a.org_id into v_area_org from public.areas a where a.id = new.area_id;
  select p.org_id, p.is_active into v_profile_org, v_profile_active
  from public.profiles p where p.id = new.user_id;

  if v_area_org is distinct from v_profile_org then
    raise exception 'AREA_MEMBER_ORG_MISMATCH' using errcode = 'P0001';
  end if;

  if not coalesce(v_profile_active, false) then
    raise exception 'AREA_MEMBER_INACTIVE' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger area_members_guard_org
  before insert or update of area_id, user_id on public.area_members
  for each row execute function public.area_members_guard_org();

revoke execute on function public.area_members_guard_org() from public, anon, authenticated;

-- Citizen-area guard - the citizen belongs to the same organization as the area.
create function public.citizen_areas_guard_org()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.citizens c where c.id = new.citizen_id and c.org_id = new.org_id
  ) then
    raise exception 'CITIZEN_AREA_ORG_MISMATCH' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger citizen_areas_guard_org
  before insert or update on public.citizen_areas
  for each row execute function public.citizen_areas_guard_org();

revoke execute on function public.citizen_areas_guard_org() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS helpers - admins see every area of their org; inactive callers see none
-- ---------------------------------------------------------------------------
create function public.current_area_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select a.id
  from public.areas a
  join public.profiles p on p.id = auth.uid() and p.is_active and p.org_id = a.org_id
  where p.role = 'admin'
     or exists (select 1 from public.area_members m where m.area_id = a.id and m.user_id = p.id)
$$;

create function public.is_area_member(p_area_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.areas a
    join public.profiles p on p.id = auth.uid() and p.is_active and p.org_id = a.org_id
    where a.id = p_area_id
      and (
        p.role = 'admin'
        or exists (select 1 from public.area_members m where m.area_id = a.id and m.user_id = p.id)
      )
  )
$$;

-- Lead helper - area_lead role with membership, or explicit is_lead flag (admins checked separately).
create function public.is_area_lead(p_area_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.area_members m
    join public.profiles p on p.id = m.user_id and p.is_active
    join public.areas a on a.id = m.area_id and a.org_id = p.org_id
    where m.area_id = p_area_id
      and m.user_id = auth.uid()
      and (m.is_lead or p.role = 'area_lead')
  )
$$;

revoke execute on function public.current_area_ids() from public, anon;
revoke execute on function public.is_area_member(uuid) from public, anon;
revoke execute on function public.is_area_lead(uuid) from public, anon;
grant execute on function public.current_area_ids() to authenticated, service_role;
grant execute on function public.is_area_member(uuid) to authenticated, service_role;
grant execute on function public.is_area_lead(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Grants - anon nothing; authenticated limited to RLS-governed operations
-- ---------------------------------------------------------------------------
revoke all on public.areas, public.area_members, public.citizen_areas from anon;
revoke all on public.areas, public.area_members, public.citizen_areas from authenticated;
grant select, insert, update on public.areas to authenticated;
grant select, insert, update, delete on public.area_members to authenticated;

-- ---------------------------------------------------------------------------
-- RLS - org members read; only admins of the same org write (citizen_areas policies in inspectoria_rls)
-- ---------------------------------------------------------------------------
alter table public.areas enable row level security;
alter table public.area_members enable row level security;
alter table public.citizen_areas enable row level security;

create policy areas_select on public.areas
  for select to authenticated
  using (org_id = public.current_org_id());

create policy areas_admin_insert on public.areas
  for insert to authenticated
  with check (org_id = public.current_org_id() and public.current_user_role() = 'admin');

create policy areas_admin_update on public.areas
  for update to authenticated
  using (org_id = public.current_org_id() and public.current_user_role() = 'admin')
  with check (org_id = public.current_org_id() and public.current_user_role() = 'admin');

create policy area_members_select on public.area_members
  for select to authenticated
  using (
    exists (select 1 from public.areas a where a.id = area_id and a.org_id = public.current_org_id())
  );

create policy area_members_admin_insert on public.area_members
  for insert to authenticated
  with check (
    public.current_user_role() = 'admin'
    and exists (select 1 from public.areas a where a.id = area_id and a.org_id = public.current_org_id())
  );

create policy area_members_admin_update on public.area_members
  for update to authenticated
  using (
    public.current_user_role() = 'admin'
    and exists (select 1 from public.areas a where a.id = area_id and a.org_id = public.current_org_id())
  )
  with check (
    public.current_user_role() = 'admin'
    and exists (select 1 from public.areas a where a.id = area_id and a.org_id = public.current_org_id())
  );

create policy area_members_admin_delete on public.area_members
  for delete to authenticated
  using (
    public.current_user_role() = 'admin'
    and exists (select 1 from public.areas a where a.id = area_id and a.org_id = public.current_org_id())
  );
