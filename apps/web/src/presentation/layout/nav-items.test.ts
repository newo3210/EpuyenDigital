import { esAR } from '@/i18n/es-AR';
import { areaNavLinks, visibleNavItems } from './nav-items';

const hrefs = (role: Parameters<typeof visibleNavItems>[0]) => visibleNavItems(role).map((item) => item.href);

// Role filtering - Soporte for admin and support, Administración for admins only; everything else for all roles.
describe('visibleNavItems', () => {
  it('hides Soporte and Administración from operators', () => {
    expect(hrefs('operator')).toEqual(['/inbox', '/citizens', '/tasks', '/settings/profile']);
  });

  it('hides Soporte and Administración from area leads', () => {
    expect(hrefs('area_lead')).not.toContain('/support/errors');
    expect(hrefs('area_lead')).not.toContain('/admin');
  });

  it('shows Soporte but not Administración to support', () => {
    expect(hrefs('support')).toEqual(['/inbox', '/citizens', '/tasks', '/settings/profile', '/support/errors']);
  });

  it('shows Soporte and Administración to admins', () => {
    expect(hrefs('admin')).toEqual(['/inbox', '/citizens', '/tasks', '/settings/profile', '/support/errors', '/admin']);
  });
});

// Area links - Conversaciones, Registros and Bot under /areas/[slug].
describe('areaNavLinks', () => {
  it('builds the three area sections in order', () => {
    expect(areaNavLinks('inspectoria').map(({ href, label }) => ({ href, label }))).toEqual([
      { href: '/areas/inspectoria/conversations', label: esAR.areas.nav.conversations },
      { href: '/areas/inspectoria/registrations', label: esAR.areas.nav.registrations },
      { href: '/areas/inspectoria/bot', label: esAR.areas.nav.bot },
    ]);
  });
});
