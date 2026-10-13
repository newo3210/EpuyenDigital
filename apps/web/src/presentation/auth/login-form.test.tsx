import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { esAR } from '@/i18n/es-AR';
import { LoginForm } from './login-form';

// Server action mock - the form must only call it with valid input.
const { signInAction } = vi.hoisted(() => ({
  signInAction: vi.fn<(state: unknown, formData: FormData) => Promise<Record<string, unknown>>>(async () => ({})),
}));
vi.mock('@/features/auth/actions', () => ({ signInAction }));

const copy = esAR.auth;

// Form helpers - fill fields by their accessible labels and submit.
async function fillAndSubmit(values: { identifier?: string; password?: string }) {
  const user = userEvent.setup();
  if (values.identifier) await user.type(screen.getByLabelText('Usuario'), values.identifier);
  if (values.password) await user.type(screen.getByLabelText(copy.login.passwordLabel), values.password);
  await user.click(screen.getByRole('button', { name: copy.login.submit }));
}

beforeEach(() => {
  signInAction.mockClear();
});

// Fields - a single "Usuario" text field and the password; no email or reset link shown (D16).
describe('LoginForm - fields', () => {
  it('shows a Usuario text field for usernames and no email field', () => {
    render(<LoginForm />);

    const identifier = screen.getByLabelText('Usuario');
    expect(identifier).toHaveAttribute('type', 'text');
    expect(identifier).toHaveAttribute('autocomplete', 'username');
    expect(identifier).toHaveAttribute('autocapitalize', 'none');
    expect(screen.queryByLabelText(/email/i)).toBeNull();
  });

  it('offers no password reset link', () => {
    render(<LoginForm />);

    expect(screen.queryByText(/olvid/i)).toBeNull();
  });
});

// Client validation - field errors are announced and no request is sent.
describe('LoginForm - validation', () => {
  it('flags both empty fields', async () => {
    render(<LoginForm />);

    await fillAndSubmit({});

    expect(await screen.findByText(copy.errors.usernameRequired)).toBeInTheDocument();
    expect(screen.getByText(copy.errors.passwordRequired)).toBeInTheDocument();
    expect(screen.getByLabelText('Usuario')).toHaveAttribute('aria-invalid', 'true');
    expect(signInAction).not.toHaveBeenCalled();
  });

  it('flags a username outside the pattern', async () => {
    render(<LoginForm />);

    await fillAndSubmit({ identifier: 'juan perez', password: 'secret-123' });

    expect(await screen.findByText(copy.errors.invalidUsername)).toBeInTheDocument();
    expect(signInAction).not.toHaveBeenCalled();
  });

  it('flags a malformed email typed in the Usuario field', async () => {
    render(<LoginForm />);

    await fillAndSubmit({ identifier: 'ana@', password: 'secret-123' });

    expect(await screen.findByText(copy.errors.invalidEmail)).toBeInTheDocument();
    expect(signInAction).not.toHaveBeenCalled();
  });
});

// Submission - valid input reaches the server action with the safe next target.
describe('LoginForm - submit', () => {
  it('sends the normalized username, password and next to the server action', async () => {
    render(<LoginForm next="/support/errors" />);

    await fillAndSubmit({ identifier: 'Inspector.Juan', password: 'secret-123' });

    await waitFor(() => expect(signInAction).toHaveBeenCalledTimes(1));
    const formData = signInAction.mock.calls[0]?.[1];
    expect(formData?.get('identifier')).toBe('inspector.juan');
    expect(formData?.get('password')).toBe('secret-123');
    expect(formData?.get('next')).toBe('/support/errors');
  });

  it('announces the generic failure returned by the server', async () => {
    signInAction.mockResolvedValueOnce({ message: copy.errors.invalidCredentials });
    render(<LoginForm />);

    await fillAndSubmit({ identifier: 'juan', password: 'wrong' });

    expect(await screen.findByRole('alert')).toHaveTextContent('Usuario o contraseña incorrectos.');
  });
});

// Pre-hydration fallback - native submit must target the server action, never a GET with credentials.
describe('LoginForm - native submit', () => {
  it('binds the form to an action instead of the default GET to the current URL', () => {
    const { container } = render(<LoginForm next="/inbox" />);

    const form = container.querySelector('form');
    expect(form?.getAttribute('action')).toBeTruthy();
    expect(form?.getAttribute('method')?.toLowerCase()).not.toBe('get');
  });

  it('carries the next target in a hidden input', () => {
    const { container } = render(<LoginForm next="/support/errors" />);

    const hidden = container.querySelector<HTMLInputElement>('input[type="hidden"][name="next"]');
    expect(hidden?.value).toBe('/support/errors');
  });

  it('omits the hidden next input when there is no target', () => {
    const { container } = render(<LoginForm />);

    expect(container.querySelector('input[name="next"]')).toBeNull();
  });

  // The real method="POST" comes from Next's server reference; it is checked by the GET /login HTTP smoke.
  it('wires the server markup to the bound server action reference', () => {
    const formActionFields = vi.fn(() => ({
      name: '$ACTION_ID_login',
      action: '',
      encType: 'multipart/form-data',
      method: 'POST',
      data: null,
    }));
    const boundReference = Object.assign(() => undefined, { $$FORM_ACTION: formActionFields });
    Object.assign(signInAction, { $$FORM_ACTION: formActionFields, bind: () => boundReference });

    try {
      const html = renderToString(<LoginForm next="/inbox" />);

      expect(formActionFields).toHaveBeenCalled();
      expect(html).toContain('name="$ACTION_ID_login"');
      expect(html).not.toContain('React form unexpectedly submitted');
    } finally {
      Reflect.deleteProperty(signInAction, '$$FORM_ACTION');
      Reflect.deleteProperty(signInAction, 'bind');
    }
  });
});

// Lockout notice - reason message from requireOperator is shown on arrival.
describe('LoginForm - notice', () => {
  it('shows the lockout notice', () => {
    render(<LoginForm notice={copy.errors.inactive} />);

    expect(screen.getByRole('status')).toHaveTextContent(copy.errors.inactive);
  });
});
