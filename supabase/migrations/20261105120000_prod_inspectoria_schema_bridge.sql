-- Bridge the live Inspectoría schema to the columns later main migrations assume.
-- Change: prod-schema-bridge
-- Fresh main resets have no areas table at this point; the area section is a no-op there.
-- Inspectoría-only objects (slug, username, citizen_areas, hashed webhook secrets) stay.

-- ---------------------------------------------------------------------------
-- Legacy webhook secret - 20261107010000 comments on this column; Inspectoría dropped it
-- ---------------------------------------------------------------------------
alter table public.whatsapp_line_secrets
  add column if not exists webhook_secret text;

comment on column public.whatsapp_line_secrets.webhook_secret is
  'Legacy plaintext webhook secret. Restored nullable so later migrations and the main reader can see the column. Hashed secrets stay in webhook_secret_hash.';

-- ---------------------------------------------------------------------------
-- Job types - Inspectoría check rejects types that later main functions insert
-- ---------------------------------------------------------------------------
alter table public.jobs
  drop constraint if exists jobs_job_type_check;

-- ---------------------------------------------------------------------------
-- Areas - add default and SLA columns when the Inspectoría table already exists
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.areas') is null then
    return;
  end if;

  alter table public.areas
    add column if not exists is_default boolean not null default false,
    add column if not exists sla_warning_minutes integer,
    add column if not exists sla_critical_minutes integer;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'areas'
      and column_name = 'slug'
  ) then
    alter table public.areas
      alter column slug drop not null;
  end if;

  alter table public.areas
    drop constraint if exists areas_color_check;
  alter table public.areas
    add constraint areas_color_check
    check (color is null or color ~ '^#[0-9A-Fa-f]{6}$');

  alter table public.areas
    drop constraint if exists areas_sla_warning_minutes_check;
  alter table public.areas
    add constraint areas_sla_warning_minutes_check
    check (sla_warning_minutes is null or sla_warning_minutes > 0);

  alter table public.areas
    drop constraint if exists areas_sla_critical_minutes_check;
  alter table public.areas
    add constraint areas_sla_critical_minutes_check
    check (sla_critical_minutes is null or sla_critical_minutes > 0);

  alter table public.areas
    drop constraint if exists areas_sla_critical_gte_warning;
  alter table public.areas
    add constraint areas_sla_critical_gte_warning
    check (
      sla_warning_minutes is null
      or sla_critical_minutes is null
      or sla_critical_minutes >= sla_warning_minutes
    );
end $$;

-- ---------------------------------------------------------------------------
-- Default area - Mesa de Entrada is the shared-line default; existing area ids stay
-- ---------------------------------------------------------------------------
do $$
declare
  org record;
  mesa_id uuid;
  has_slug boolean;
begin
  if to_regclass('public.areas') is null then
    return;
  end if;

  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'areas'
      and column_name = 'slug'
  ) into has_slug;

  for org in
    select distinct a.org_id
    from public.areas a
  loop
    select a.id into mesa_id
    from public.areas a
    where a.org_id = org.org_id
      and a.name = 'Mesa de Entrada'
    limit 1;

    if mesa_id is null then
      if has_slug then
        insert into public.areas (org_id, name, slug, description, color, is_active, is_default)
        values (
          org.org_id,
          'Mesa de Entrada',
          'mesa-de-entrada',
          'Cola general de mensajería municipal',
          '#1b4f72',
          true,
          false
        )
        returning id into mesa_id;
      else
        insert into public.areas (org_id, name, description, color, is_active, is_default)
        values (
          org.org_id,
          'Mesa de Entrada',
          'Cola general de mensajería municipal',
          '#1b4f72',
          true,
          false
        )
        returning id into mesa_id;
      end if;
    end if;

    update public.areas
    set is_default = false
    where org_id = org.org_id
      and id is distinct from mesa_id
      and is_default;

    update public.areas
    set is_default = true
    where id = mesa_id
      and is_default is distinct from true;
  end loop;
end $$;
