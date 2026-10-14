import {
  adminCredentialsSchema,
  assertProjectRef,
  credentialsNeeded,
  formatSummary,
  parseBootstrapEnv,
  planBootstrap,
  projectRefFromUrl,
} from './bootstrap/plan';
import { ask, askHidden } from './bootstrap/prompt';
import { applyBootstrap, createBootstrapClient, readBootstrapState } from './bootstrap/supabase-io';

// Admin field validators - reuse the credential schema field by field so prompts can re-ask.
const fields = adminCredentialsSchema.shape;

// readUsername - BOOTSTRAP_ADMIN_USERNAME or prompt; normalized like the panel.
async function readUsername(): Promise<string> {
  const raw = process.env.BOOTSTRAP_ADMIN_USERNAME || (await ask('Admin username: '));
  const parsed = fields.username.safeParse(raw);
  if (!parsed.success) throw new Error('Invalid username: 3-30 chars, lowercase letters, digits, . _ - (starting with a letter or digit)');
  return parsed.data;
}

// readFullName - BOOTSTRAP_ADMIN_FULL_NAME or prompt (2-80 chars).
async function readFullName(): Promise<string> {
  const raw = process.env.BOOTSTRAP_ADMIN_FULL_NAME || (await ask('Admin full name: '));
  const parsed = fields.fullName.safeParse(raw);
  if (!parsed.success) throw new Error('Invalid full name: 2-80 characters');
  return parsed.data;
}

// readPassword - BOOTSTRAP_ADMIN_PASSWORD or hidden prompt typed twice; never printed.
async function readPassword(): Promise<string> {
  const fromEnv = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const password = fromEnv || (await askHidden('Admin password (min 10, hidden): '));
  if (!fields.password.safeParse(password).success) throw new Error('Invalid password: at least 10 characters');
  if (!fromEnv && (await askHidden('Repeat password: ')) !== password) throw new Error('Passwords do not match');
  return password;
}

// Entry point - guard the target project, read state, plan, ask only what is needed, apply, summarize.
async function main(): Promise<void> {
  const env = parseBootstrapEnv(process.env);
  const ref = projectRefFromUrl(env.url);
  console.log(`Target project: ${ref ?? 'unknown'} (${env.url})`);
  const confirmation = env.confirmProjectRef ?? (await ask('Type the project ref to confirm: '));
  assertProjectRef(env.url, confirmation);

  const client = createBootstrapClient(env.url, env.serviceRoleKey);
  const username = await readUsername();
  const { state, context } = await readBootstrapState(client, username);
  const actions = planBootstrap(state);
  const needed = credentialsNeeded(actions);

  const admin = {
    fullName: needed.fullName ? await readFullName() : null,
    password: needed.password ? await readPassword() : null,
  };
  const { secret } = await applyBootstrap(client, actions, context, admin);
  console.log(formatSummary({ actions, username, secret }));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Bootstrap failed');
  process.exit(1);
});
