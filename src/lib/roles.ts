import { ALL_ROLES, type Profile, type StaffRole } from '../types/database';

export const ROLE_LABELS: Record<StaffRole, string> = {
  owner: 'المالك',
  admin: 'مدير النظام',
  reception: 'الاستقبال',
  therapist: 'أخصائي علاج طبيعي',
  nurse: 'تمريض',
  secretary: 'سكرتارية',
};

export const ROLE_DASHBOARD_DESCRIPTIONS: Record<StaffRole, string> = {
  owner:
    'أهلاً بك. يمكنك متابعة مواعيد اليوم وإدارة المرضى وفريق العمل من القائمة.',
  admin:
    'أهلاً بك. يمكنك متابعة مواعيد اليوم وإدارة المرضى وفريق العمل من القائمة.',
  reception:
    'أهلاً بك. يمكنك متابعة جدول اليوم لجميع الأخصائيين وحجز المواعيد وتسجيل المرضى.',
  therapist:
    'أهلاً بك. تعرض هذه الصفحة مواعيدك اليوم فقط مع تحديث حالة كل جلسة.',
  nurse:
    'أهلاً بك في نظام العيادة. يمكنك مراجعة وتحديث بيانات حسابك من صفحة حسابي، وستظهر مهام التمريض اليومية هنا في المراحل القادمة.',
  secretary:
    'أهلاً بك في نظام العيادة. يمكنك مراجعة وتحديث بيانات حسابك من صفحة حسابي، وستظهر أدوات السكرتارية هنا في المراحل القادمة.',
};

export function isAdminRole(role: StaffRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

export function canAccessClinical(role: StaffRole | null | undefined): boolean {
  return (
    role === 'owner' ||
    role === 'admin' ||
    role === 'reception' ||
    role === 'therapist'
  );
}

export function canManagePatientsAndAppointments(
  role: StaffRole | null | undefined,
): boolean {
  return role === 'owner' || role === 'admin' || role === 'reception';
}

export function getDefaultRouteForRole(role: StaffRole): '/team' | '/me' {
  return isAdminRole(role) ? '/team' : '/me';
}

export function getAssignableRoles(callerRole: StaffRole): readonly StaffRole[] {
  if (callerRole === 'owner') {
    return ALL_ROLES;
  }
  if (callerRole === 'admin') {
    return ALL_ROLES.filter((r) => r !== 'owner');
  }
  return [];
}

export function canManageStaffRow(
  callerRole: StaffRole,
  callerId: string,
  target: Profile,
): boolean {
  if (target.id === callerId) {
    return false;
  }
  if (callerRole === 'owner') {
    return true;
  }
  if (callerRole === 'admin') {
    return target.role !== 'owner';
  }
  return false;
}
