// Pooler defaults - production project region (session mode, IPv4) used by `npm run db:push:prod`.
export const DEFAULT_POOLER_HOST = 'aws-0-ca-central-1.pooler.supabase.com';
const PROJECT_REF_PATTERN = /^[a-z0-9]{20}$/;

// buildPoolerDbUrl - postgres.<ref> tenant user, URL-encoded password, port 5432; errors name variables only.
export function buildPoolerDbUrl({ projectRef, password, host = DEFAULT_POOLER_HOST }) {
  if (!PROJECT_REF_PATTERN.test(projectRef ?? '')) throw new Error('SUPABASE_PROJECT_REF is missing or invalid');
  if (!password) throw new Error('SUPABASE_CLOUD_DB_PASSWORD is missing');
  return `postgresql://postgres.${projectRef}:${encodeURIComponent(password)}@${host}:5432/postgres`;
}

// redactDbUrl - connection string safe to print.
export function redactDbUrl(url) {
  return url.replace(/^(postgres(?:ql)?:\/\/[^:/@]+:)[^@]*@/, '$1***@');
}
