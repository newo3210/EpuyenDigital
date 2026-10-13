import { esAR } from '@/i18n/es-AR';
import { signIn, type SignInDeps } from './sign-in';

// Test deps - password sign-in port that succeeds unless told otherwise, org slug `epuyen`.
function makeDeps(succeeds = true) {
  const signInWithPassword = vi.fn<SignInDeps['signInWithPassword']>(async () => succeeds);
  return { signInWithPassword, orgSlug: 'epuyen' };
}

// Valid credentials - the username is mapped to the synthetic auth email before reaching the port.
describe('signIn - valid input', () => {
  it('signs in with the synthetic email of a username', async () => {
    const deps = makeDeps();

    const result = await signIn({ identifier: 'juan', password: 'secret-123' }, deps);

    expect(result).toEqual({ status: 'ok' });
    expect(deps.signInWithPassword).toHaveBeenCalledWith({
      email: 'juan@users.epuyen.invalid',
      password: 'secret-123',
    });
  });

  it('treats the username case-insensitively', async () => {
    const deps = makeDeps();

    await signIn({ identifier: ' Inspector.Juan ', password: 'secret-123' }, deps);

    expect(deps.signInWithPassword).toHaveBeenCalledWith({
      email: 'inspector.juan@users.epuyen.invalid',
      password: 'secret-123',
    });
  });

  it('signs in with trimmed, lower-cased email when the identifier has @', async () => {
    const deps = makeDeps();

    const result = await signIn({ identifier: '  Ana@Epuyen.gob.ar ', password: 'secret-123' }, deps);

    expect(result).toEqual({ status: 'ok' });
    expect(deps.signInWithPassword).toHaveBeenCalledWith({ email: 'ana@epuyen.gob.ar', password: 'secret-123' });
  });

  it('returns the generic message when Supabase rejects the credentials', async () => {
    const deps = makeDeps(false);

    const result = await signIn({ identifier: 'juan', password: 'wrong' }, deps);

    expect(result).toEqual({ status: 'failed', message: 'Usuario o contraseña incorrectos.' });
  });
});

// Invalid input - field errors are returned and the auth port is never called.
describe('signIn - invalid input', () => {
  it('flags a username outside the pattern', async () => {
    const deps = makeDeps();

    const result = await signIn({ identifier: 'j', password: 'secret-123' }, deps);

    expect(result).toEqual({ status: 'invalid', fieldErrors: { identifier: esAR.auth.errors.invalidUsername } });
    expect(deps.signInWithPassword).not.toHaveBeenCalled();
  });

  it('flags a malformed email', async () => {
    const deps = makeDeps();

    const result = await signIn({ identifier: 'not-an-email@', password: 'secret-123' }, deps);

    expect(result).toEqual({ status: 'invalid', fieldErrors: { identifier: esAR.auth.errors.invalidEmail } });
    expect(deps.signInWithPassword).not.toHaveBeenCalled();
  });

  it('flags an empty password', async () => {
    const deps = makeDeps();

    const result = await signIn({ identifier: 'juan', password: '' }, deps);

    expect(result).toEqual({ status: 'invalid', fieldErrors: { password: esAR.auth.errors.passwordRequired } });
    expect(deps.signInWithPassword).not.toHaveBeenCalled();
  });

  it('flags both fields when the payload is missing', async () => {
    const deps = makeDeps();

    const result = await signIn({}, deps);

    expect(result).toEqual({
      status: 'invalid',
      fieldErrors: { identifier: esAR.auth.errors.usernameRequired, password: esAR.auth.errors.passwordRequired },
    });
    expect(deps.signInWithPassword).not.toHaveBeenCalled();
  });
});
