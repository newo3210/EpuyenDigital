import type { Profile } from '@epuyen/shared';

// Caller shape - role and active flag of the signed-in profile.
type Caller = Pick<Profile, 'role' | 'isActive'>;

// canManageBot - send mode and secret rotation are admin-only (set_bot_send_mode / rotate_line_webhook_secret).
export function canManageBot(caller: Caller): boolean {
  return caller.isActive && caller.role === 'admin';
}

// canOperateArea - retry / reset for admins or leads of this area (is_area_lead); SQL re-checks both.
export function canOperateArea(caller: Caller, isLeadOfArea: boolean): boolean {
  if (!caller.isActive) return false;
  return caller.role === 'admin' || isLeadOfArea;
}
