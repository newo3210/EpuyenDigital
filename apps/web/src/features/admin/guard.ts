import type { Profile } from '@epuyen/shared';

// isActiveAdmin - admin actions re-check the caller even when the page guard already ran.
export function isActiveAdmin(caller: Pick<Profile, 'role' | 'isActive'>): boolean {
  return caller.isActive && caller.role === 'admin';
}
