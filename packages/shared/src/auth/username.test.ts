import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SYNTHETIC_EMAIL_TLD,
  USERNAME_PATTERN,
  normalizeUsername,
  usernameSchema,
  usernameToAuthEmail,
} from './username';

// SQL check source - the profiles_username migration is the database twin of USERNAME_PATTERN.
const usernameMigration = readFileSync(
  new URL('../../../../supabase/migrations/20261013000050_profiles_username.sql', import.meta.url),
  'utf8',
);

// Pattern parity - client and database must accept exactly the same usernames.
describe('USERNAME_PATTERN', () => {
  it('is identical to the SQL check in the profiles_username migration', () => {
    expect(usernameMigration).toContain(`'${USERNAME_PATTERN.source}'`);
  });
});

// Username schema - trim, lowercase, then pattern.
describe('usernameSchema', () => {
  it.each(['ana', 'inspector.juan', 'op_01', 'a-b', '0ab', 'a'.repeat(30)])('accepts %s', (value) => {
    expect(usernameSchema.safeParse(value).success).toBe(true);
  });

  it.each(['ab', '.ana', '_ana', '-ana', 'ana perez', 'añá', 'ana@x', 'a'.repeat(31), ''])(
    'rejects %s',
    (value) => {
      expect(usernameSchema.safeParse(value).success).toBe(false);
    },
  );

  it('lowercases and trims before validating', () => {
    expect(usernameSchema.parse('  Inspector.Juan ')).toBe('inspector.juan');
  });
});

// Normalize - same transform as the schema without throwing.
describe('normalizeUsername', () => {
  it('returns the canonical username or null', () => {
    expect(normalizeUsername('ANA')).toBe('ana');
    expect(normalizeUsername('a b')).toBeNull();
  });
});

// Synthetic auth email - non-deliverable address derived from username and org slug.
describe('usernameToAuthEmail', () => {
  it('builds <username>@users.<org-slug>.invalid', () => {
    expect(usernameToAuthEmail('juan', 'epuyen')).toBe('juan@users.epuyen.invalid');
    expect(SYNTHETIC_EMAIL_TLD).toBe('invalid');
  });

  it('is case-insensitive on the username', () => {
    expect(usernameToAuthEmail('Inspector.Juan', 'epuyen')).toBe('inspector.juan@users.epuyen.invalid');
  });

  it('rejects invalid usernames', () => {
    expect(() => usernameToAuthEmail('a b', 'epuyen')).toThrow();
  });

  it('rejects invalid org slugs', () => {
    expect(() => usernameToAuthEmail('juan', 'Epu yen')).toThrow();
    expect(() => usernameToAuthEmail('juan', '')).toThrow();
  });
});
