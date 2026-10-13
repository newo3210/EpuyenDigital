import { usernameToAuthEmail } from '@epuyen/shared';

// resolveAuthEmail - identifiers with `@` pass through; usernames map to the synthetic org address (D16).
export function resolveAuthEmail(identifier: string, orgSlug: string): string {
  return identifier.includes('@') ? identifier : usernameToAuthEmail(identifier, orgSlug);
}
