-- Seed (local only, loaded by `supabase db reset`) - epuyen org, Inspectoría area and line, safe send settings, neighborhood codes
-- Organization columns: foundation (id, name, slug) + timezone/updated_at added by the Inspectoría core migration.

insert into public.organizations (id, name, slug, timezone)
values (
  '00000000-0000-4000-8000-000000000001',
  'Municipalidad de Epuyén',
  'epuyen',
  'America/Argentina/Buenos_Aires'
)
on conflict (slug) do nothing;

-- Inspectoría area - owner of the WhatsApp line and of every row created from its traffic.
insert into public.areas (id, org_id, name, slug)
values (
  '00000000-0000-4000-8000-000000000003',
  '00000000-0000-4000-8000-000000000001',
  'Inspectoría',
  'inspectoria'
)
on conflict (org_id, slug) do nothing;

-- Local default stays safe: dry_run and an empty allowlist (production is bootstrapped separately).
insert into public.org_settings (
  org_id, send_mode, allowlist_phones, registration_session_ttl_hours, privacy_notice_version
) values (
  '00000000-0000-4000-8000-000000000001',
  'dry_run',
  '{}',
  24,
  'v1'
)
on conflict (org_id) do nothing;

insert into public.whatsapp_lines (
  id, org_id, area_id, name, display_phone, evolution_instance, status
) values (
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000003',
  'Inspectoría',
  '+5492944216586',
  'inspectoria',
  'active'
)
on conflict (evolution_instance) do nothing;

-- Dev webhook secret - only its SHA-256 hex hash is stored; plaintext `dev-webhook-secret-change-me` lives in .env.example.
insert into public.whatsapp_line_secrets (line_id, webhook_secret_hash)
values (
  '00000000-0000-4000-8000-000000000002',
  encode(sha256(convert_to('dev-webhook-secret-change-me', 'UTF8')), 'hex')
)
on conflict (line_id) do update set webhook_secret_hash = excluded.webhook_secret_hash;

insert into public.neighborhood_codes (org_id, neighborhood_normalized, code)
values
  ('00000000-0000-4000-8000-000000000001', 'centro', 'CENT'),
  ('00000000-0000-4000-8000-000000000001', 'epuyen', 'EPU')
on conflict (org_id, neighborhood_normalized) do nothing;
