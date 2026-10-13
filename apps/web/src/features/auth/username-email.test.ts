import { resolveAuthEmail } from './username-email';

// Identifier → auth email - usernames map to the synthetic address; emails pass through (D16).
describe('resolveAuthEmail', () => {
  it('maps a username to <username>@users.<org>.invalid', () => {
    expect(resolveAuthEmail('inspector.juan', 'epuyen')).toBe('inspector.juan@users.epuyen.invalid');
  });

  it('uses the configured org slug', () => {
    expect(resolveAuthEmail('ana', 'otra-muni')).toBe('ana@users.otra-muni.invalid');
  });

  it('passes an email through unchanged', () => {
    expect(resolveAuthEmail('ana@epuyen.gob.ar', 'epuyen')).toBe('ana@epuyen.gob.ar');
  });
});
