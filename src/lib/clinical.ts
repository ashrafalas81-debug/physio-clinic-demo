import type {
  AppointmentStatus,
  Department,
  Gender,
} from '../types/database';

export const GENDER_LABELS: Record<Gender, string> = {
  male: 'ذكر',
  female: 'أنثى',
};

export const DEPARTMENT_LABELS: Record<Department, string> = {
  physio: 'علاج طبيعي',
  pediatric: 'أطفال',
};

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: 'مجدول',
  arrived: 'حضر',
  completed: 'مكتملة',
  no_show: 'لم يحضر',
  cancelled: 'ملغي',
};

export const DURATION_OPTIONS = [30, 45, 60, 90] as const;

export function calculateAgeLabel(dateOfBirth: string | null): string {
  if (!dateOfBirth) return '—';

  const parts = dateOfBirth.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return '—';
  }

  const [birthYear, birthMonth, birthDay] = parts as [number, number, number];
  const now = new Date();
  let years = now.getFullYear() - birthYear;
  const monthDiff = now.getMonth() + 1 - birthMonth;

  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birthDay)) {
    years -= 1;
  }

  if (years < 0) return '—';
  if (years === 0) return 'أقل من سنة';
  if (years === 1) return 'سنة واحدة';
  if (years === 2) return 'سنتان';
  if (years >= 3 && years <= 10) return `${years} سنوات`;
  return `${years} سنة`;
}
