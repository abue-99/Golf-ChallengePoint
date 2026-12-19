/**
 * Coaches (and club admins) can use the app as a player for themselves:
 * own missions, rounds, videos, to-dos and XP. The choice is stored in
 * `users.viewAs`; access tokens then carry role PLAYER plus `realRole`, so
 * every role check (API and web) treats the coach as a player. Switching
 * back always checks the real role in the database.
 */
export const CAN_SWITCH_VIEW = ['COACH', 'ADMIN'] as const;

export function canSwitchView(role: string | null | undefined) {
  return (CAN_SWITCH_VIEW as readonly string[]).includes(role ?? '');
}

/** Role the app uses for this user right now. */
export function effectiveRole(user: {
  role: string;
  viewAs?: string | null;
}): string {
  return canSwitchView(user.role) && user.viewAs === 'PLAYER'
    ? 'PLAYER'
    : user.role;
}
