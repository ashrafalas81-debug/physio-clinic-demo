import type { PatientSessionBalance } from '../types/database';

interface PackageBalanceBadgeProps {
  balance: PatientSessionBalance | undefined;
  showPositive?: boolean;
}

export function formatRemainingSessionsArabic(remaining: number): string {
  if (remaining === 0) return '0 جلسات';
  if (remaining === 1) return 'جلسة واحدة';
  if (remaining === 2) return 'جلستان';
  if (remaining >= 3 && remaining <= 10) return `${remaining} جلسات`;
  return `${remaining} جلسة`;
}

export function PackageBalanceBadge({
  balance,
  showPositive = false,
}: PackageBalanceBadgeProps) {
  if (!balance) {
    return null;
  }

  if (balance.remaining_sessions === 0) {
    return (
      <span className="inline-flex items-center rounded-md border border-danger-border bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">
        باقة مخلّصة
      </span>
    );
  }

  if (balance.remaining_sessions === 1) {
    return (
      <span className="inline-flex items-center rounded-md border border-warning-border bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning">
        متبقي جلسة واحدة
      </span>
    );
  }

  if (!showPositive) {
    return null;
  }

  return (
    <span className="inline-flex items-center rounded-md border border-border bg-paper px-2 py-0.5 text-xs font-medium text-ink">
      متبقي {formatRemainingSessionsArabic(balance.remaining_sessions)}
    </span>
  );
}
