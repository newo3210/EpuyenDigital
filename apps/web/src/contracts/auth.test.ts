import { esAR } from '@/i18n/es-AR';
import { loginSchema } from './auth';

const errors = esAR.auth.errors;

// Field error helper - first message for one login field, or undefined.
function fieldError(input: unknown, field: 'identifier' | 'password'): string | undefined {
  const parsed = loginSchema.safeParse(input);
  return parsed.success ? undefined : parsed.error.flatten().fieldErrors[field]?.[0];
}

// Identifier - username (case-insensitive) or, when it contains `@`, an email (D16).
describe('loginSchema - identifier', () => {
  it('trims and lower-cases a username', () => {
    expect(loginSchema.parse({ identifier: '  Inspector.Juan ', password: 'x' })).toEqual({
      identifier: 'inspector.juan',
      password: 'x',
    });
  });

  it('keeps an identifier with @ as a normalized email', () => {
    expect(loginSchema.parse({ identifier: ' Ana@Epuyen.gob.ar ', password: 'x' }).identifier).toBe(
      'ana@epuyen.gob.ar',
    );
  });

  it('rejects a username outside the pattern', () => {
    expect(fieldError({ identifier: 'ab', password: 'x' }, 'identifier')).toBe(errors.invalidUsername);
    expect(fieldError({ identifier: 'juan perez', password: 'x' }, 'identifier')).toBe(errors.invalidUsername);
  });

  it('rejects a malformed email', () => {
    expect(fieldError({ identifier: 'ana@', password: 'x' }, 'identifier')).toBe(errors.invalidEmail);
  });

  it('asks for the username when empty or missing', () => {
    expect(fieldError({ identifier: '   ', password: 'x' }, 'identifier')).toBe(errors.usernameRequired);
    expect(fieldError({ password: 'x' }, 'identifier')).toBe(errors.usernameRequired);
  });
});

// Password - only presence is checked at login.
describe('loginSchema - password', () => {
  it('asks for the password when empty', () => {
    expect(fieldError({ identifier: 'juan', password: '' }, 'password')).toBe(errors.passwordRequired);
  });
});

// Copy - operator-facing wording from the operator-auth spec.
describe('login copy (es-AR)', () => {
  it('uses Usuario and the non-enumerating failure message', () => {
    expect(esAR.auth.login.identifierLabel).toBe('Usuario');
    expect(errors.invalidCredentials).toBe('Usuario o contraseña incorrectos.');
  });
});
