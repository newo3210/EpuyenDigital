import { describe, expect, it } from 'vitest';
import { DEFAULT_POOLER_HOST, buildPoolerDbUrl, redactDbUrl } from './pooler-url.mjs';

const REF = 'ornqhujsmwjaegjadjar';

describe('buildPoolerDbUrl', () => {
  it('builds the session pooler URL with the tenant user postgres.<ref>', () => {
    expect(buildPoolerDbUrl({ projectRef: REF, password: 'pw' })).toBe(
      `postgresql://postgres.${REF}:pw@${DEFAULT_POOLER_HOST}:5432/postgres`,
    );
    expect(DEFAULT_POOLER_HOST).toBe('aws-0-ca-central-1.pooler.supabase.com');
  });

  it('URL-encodes passwords with reserved characters', () => {
    expect(buildPoolerDbUrl({ projectRef: REF, password: 'p@ss:w/rd%#?' })).toContain(':p%40ss%3Aw%2Frd%25%23%3F@');
  });

  it('accepts another pooler host', () => {
    expect(buildPoolerDbUrl({ projectRef: REF, password: 'pw', host: 'aws-1-ca-central-1.pooler.supabase.com' })).toBe(
      `postgresql://postgres.${REF}:pw@aws-1-ca-central-1.pooler.supabase.com:5432/postgres`,
    );
  });

  it('names missing variables without echoing values', () => {
    expect(() => buildPoolerDbUrl({ projectRef: '', password: 'pw' })).toThrow('SUPABASE_PROJECT_REF');
    expect(() => buildPoolerDbUrl({ projectRef: 'Bad-Ref', password: 'pw' })).toThrow('SUPABASE_PROJECT_REF');
    expect(() => buildPoolerDbUrl({ projectRef: REF, password: '' })).toThrow('SUPABASE_CLOUD_DB_PASSWORD');
  });
});

describe('redactDbUrl', () => {
  it('hides the password', () => {
    const url = buildPoolerDbUrl({ projectRef: REF, password: 'top-secret' });
    expect(redactDbUrl(url)).toBe(`postgresql://postgres.${REF}:***@${DEFAULT_POOLER_HOST}:5432/postgres`);
    expect(redactDbUrl(url)).not.toContain('top-secret');
  });
});
