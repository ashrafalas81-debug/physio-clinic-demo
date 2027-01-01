import { ROLE_LABELS } from '../lib/roles';
import type { StaffRole } from '../types/database';

interface RoleBadgeProps {
  role: StaffRole;
}

export function RoleBadge({ role }: RoleBadgeProps) {
  const isElevated = role === 'owner' || role === 'admin';

  return (
    <span
      className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium ${
        isElevated
          ? 'bg-accent-soft text-accent'
          : 'bg-paper text-ink border border-border'
      }`}
    >
      {ROLE_LABELS[role]}
    </span>
  );
}
