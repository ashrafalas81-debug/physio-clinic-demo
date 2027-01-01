import { APPOINTMENT_STATUS_LABELS } from '../lib/clinical';
import type { AppointmentStatus } from '../types/database';

interface AppointmentStatusBadgeProps {
  status: AppointmentStatus;
}

const STATUS_STYLES: Record<AppointmentStatus, string> = {
  scheduled: 'border-border bg-paper text-ink',
  arrived: 'border-warning-border bg-warning-soft text-warning',
  completed: 'border-success-border bg-success-soft text-success',
  no_show: 'border-danger-border bg-danger-soft text-danger',
  cancelled: 'border-border bg-paper text-muted line-through',
};

export function AppointmentStatusBadge({ status }: AppointmentStatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {APPOINTMENT_STATUS_LABELS[status]}
    </span>
  );
}
