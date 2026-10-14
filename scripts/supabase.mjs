// Supabase CLI wrapper - loads .env.local, defaults DOCKER_HOST to Podman on Windows, forwards args.
import { spawnSync } from 'node:child_process';
import { delimiter, resolve } from 'node:path';
import { buildPoolerDbUrl, redactDbUrl } from './lib/pooler-url.mjs';

// Podman named pipe - container endpoint used by the CLI when DOCKER_HOST is not set.
const PODMAN_PIPE = 'npipe:////./pipe/podman-machine-default';
const CLI_ENTRY = resolve('node_modules', 'supabase', 'dist', 'supabase.js');

// Environment setup - .env.local values never override variables already set in the shell.
try {
  process.loadEnvFile('.env.local');
} catch {
  // .env.local is optional for CLI commands.
}
if (process.platform === 'win32' && !process.env.DOCKER_HOST) {
  process.env.DOCKER_HOST = PODMAN_PIPE;
}
process.env.PATH = `${resolve('node_modules', '.bin')}${delimiter}${process.env.PATH ?? ''}`;

// Cloud password - exposed to the CLI only for remote commands, never for the local stack.
const args = process.argv.slice(2);
const isRemoteCommand = args[0] === 'link' || (args[0] === 'db' && args[1] === 'push');
if (isRemoteCommand && process.env.SUPABASE_CLOUD_DB_PASSWORD) {
  process.env.SUPABASE_DB_PASSWORD = process.env.SUPABASE_CLOUD_DB_PASSWORD;
}

// Production subcommands - push / list / one-off reset through the session pooler; the URL (with password) is
// never printed and the CLI runs without a shell so the password never reaches cmd.exe. The reset never seeds
// (supabase/seed.sql is local-only). SUPABASE_PUSH_DB_URL overrides the pooler URL for a local rehearsal.
const PROD_SUBCOMMANDS = {
  'db:push:prod': ['db', 'push'],
  'migration:list:prod': ['migration', 'list'],
  'db:reset:prod': ['db', 'reset', '--no-seed'],
};

function runProdSubcommand(cliArgs, extraArgs) {
  let dbUrl;
  try {
    dbUrl =
      process.env.SUPABASE_PUSH_DB_URL ||
      buildPoolerDbUrl({
        projectRef: process.env.SUPABASE_PROJECT_REF,
        password: process.env.SUPABASE_CLOUD_DB_PASSWORD,
        host: process.env.SUPABASE_POOLER_HOST || undefined,
      });
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    return 1;
  }
  console.log(`Target: ${redactDbUrl(dbUrl)}`);
  const result = spawnSync(process.execPath, [CLI_ENTRY, ...cliArgs, '--db-url', dbUrl, ...extraArgs], {
    stdio: 'inherit',
    shell: false,
    env: process.env,
  });
  return result.status ?? 1;
}

// CLI invocation - production subcommands or the local supabase binary; propagates the exit code.
if (args[0] && Object.hasOwn(PROD_SUBCOMMANDS, args[0])) {
  process.exit(runProdSubcommand(PROD_SUBCOMMANDS[args[0]], args.slice(1)));
}
const command = ['supabase', ...args].join(' ');
const result = spawnSync(command, { stdio: 'inherit', shell: true, env: process.env });
process.exit(result.status ?? 1);
