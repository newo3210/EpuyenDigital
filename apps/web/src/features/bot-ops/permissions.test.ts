import { canManageBot, canOperateArea } from './permissions';

const admin = { role: 'admin', isActive: true } as const;
const lead = { role: 'area_lead', isActive: true } as const;
const operator = { role: 'operator', isActive: true } as const;

// Send mode + rotation - active admins only (set_bot_send_mode / rotate_line_webhook_secret).
describe('canManageBot', () => {
  it('allows only active admins', () => {
    expect(canManageBot(admin)).toBe(true);
    expect(canManageBot({ role: 'admin', isActive: false })).toBe(false);
    expect(canManageBot(lead)).toBe(false);
    expect(canManageBot(operator)).toBe(false);
  });
});

// Retry / reset - admins, or leads of this area (is_area_lead); plain operators read only.
describe('canOperateArea', () => {
  it('allows admins regardless of the lead flag', () => {
    expect(canOperateArea(admin, false)).toBe(true);
  });

  it('allows leads of the area only', () => {
    expect(canOperateArea(lead, true)).toBe(true);
    expect(canOperateArea(lead, false)).toBe(false);
    expect(canOperateArea(operator, true)).toBe(true);
  });

  it('denies plain operators and inactive profiles', () => {
    expect(canOperateArea(operator, false)).toBe(false);
    expect(canOperateArea({ role: 'admin', isActive: false }, true)).toBe(false);
  });
});
