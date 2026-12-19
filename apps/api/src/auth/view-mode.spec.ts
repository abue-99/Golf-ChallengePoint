import { canSwitchView, effectiveRole } from './view-mode';

describe('view mode', () => {
  it('lets coaches and admins act as players', () => {
    expect(effectiveRole({ role: 'COACH', viewAs: 'PLAYER' })).toBe('PLAYER');
    expect(effectiveRole({ role: 'ADMIN', viewAs: 'PLAYER' })).toBe('PLAYER');
    expect(effectiveRole({ role: 'COACH', viewAs: null })).toBe('COACH');
  });

  it('never changes other roles', () => {
    expect(effectiveRole({ role: 'PLAYER', viewAs: 'PLAYER' })).toBe('PLAYER');
    expect(effectiveRole({ role: 'SYSADMIN', viewAs: 'PLAYER' })).toBe(
      'SYSADMIN',
    );
    expect(canSwitchView('PLAYER')).toBe(false);
    expect(canSwitchView('COACH')).toBe(true);
  });
});
