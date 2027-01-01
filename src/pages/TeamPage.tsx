import { useCallback, useEffect, useState } from 'react';
import { AddStaffDialog } from '../components/AddStaffDialog';
import { AlertBanner } from '../components/AlertBanner';
import { ForbiddenView } from '../components/ForbiddenView';
import { Icon } from '../components/Icon';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PageHeader } from '../components/PageHeader';
import { StaffTable } from '../components/StaffTable';
import { useAuth } from '../context/AuthContext';
import { mapProfileUpdateErrorToArabic } from '../lib/errors';
import { isAdminRole } from '../lib/roles';
import { supabase } from '../lib/supabase';
import type { Profile, StaffRole } from '../types/database';

export function TeamPage() {
  const { profile } = useAuth();
  const [staff, setStaff] = useState<Profile[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);

  const authorized = Boolean(profile && isAdminRole(profile.role));

  const loadStaff = useCallback(async (): Promise<void> => {
    setLoadingStaff(true);
    setErrorMessage(null);

    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, phone, is_active, created_at')
      .order('created_at', { ascending: true });

    if (error) {
      setErrorMessage('تعذّر تحميل قائمة الفريق. يرجى المحاولة مرة أخرى.');
      setLoadingStaff(false);
      return;
    }

    setStaff(data ?? []);
    setLoadingStaff(false);
  }, []);

  useEffect(() => {
    if (!authorized) {
      setLoadingStaff(false);
      return;
    }
    void loadStaff();
  }, [authorized, loadStaff]);

  if (!profile) {
    return null;
  }

  // Non-admin users visiting /team receive a 403 screen, not a redirect
  if (!authorized) {
    return <ForbiddenView />;
  }

  async function handleChangeRole(
    member: Profile,
    nextRole: StaffRole,
  ): Promise<void> {
    if (member.role === nextRole) return;

    setBusyUserId(member.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { data, error } = await supabase
      .from('profiles')
      .update({ role: nextRole })
      .eq('id', member.id)
      .select('id, full_name, role, phone, is_active, created_at')
      .single();

    setBusyUserId(null);

    if (error || !data) {
      setErrorMessage(mapProfileUpdateErrorToArabic(error?.message));
      return;
    }

    setStaff((prev) => prev.map((row) => (row.id === data.id ? data : row)));
    setSuccessMessage(`تم تحديث الدور الوظيفي لـ ${data.full_name}.`);
  }

  async function handleToggleActive(member: Profile): Promise<void> {
    const nextActive = !member.is_active;

    setBusyUserId(member.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { data, error } = await supabase
      .from('profiles')
      .update({ is_active: nextActive })
      .eq('id', member.id)
      .select('id, full_name, role, phone, is_active, created_at')
      .single();

    setBusyUserId(null);

    if (error || !data) {
      setErrorMessage(mapProfileUpdateErrorToArabic(error?.message));
      return;
    }

    setStaff((prev) => prev.map((row) => (row.id === data.id ? data : row)));
    setSuccessMessage(
      data.is_active
        ? `تمت إعادة تفعيل حساب ${data.full_name}.`
        : `تم إيقاف حساب ${data.full_name}.`,
    );
  }

  function handleStaffCreated(createdProfile: Profile): void {
    setStaff((prev) => [...prev, createdProfile]);
    setSuccessMessage(`تم إنشاء حساب ${createdProfile.full_name} بنجاح.`);
  }

  return (
    <section aria-labelledby="team-heading" className="space-y-6">
      <PageHeader
        headingId="team-heading"
        title="الفريق"
        subtitle="إدارة حسابات الموظفين والأدوار وحالة التفعيل"
        action={
          <button
            type="button"
            onClick={() => {
              setSuccessMessage(null);
              setErrorMessage(null);
              setIsAddOpen(true);
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Icon name="plus" className="h-[18px] w-[18px]" />
            <span>إضافة موظف</span>
          </button>
        }
      />

      {errorMessage && <AlertBanner variant="error" message={errorMessage} />}
      {successMessage && (
        <AlertBanner variant="success" message={successMessage} />
      )}

      {loadingStaff ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <StaffTable
          staff={staff}
          callerId={profile.id}
          callerRole={profile.role}
          busyUserId={busyUserId}
          onChangeRole={handleChangeRole}
          onToggleActive={handleToggleActive}
        />
      )}

      <AddStaffDialog
        open={isAddOpen}
        callerRole={profile.role}
        onClose={() => setIsAddOpen(false)}
        onCreated={handleStaffCreated}
      />
    </section>
  );
}
