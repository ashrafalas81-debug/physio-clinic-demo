import { useCallback, useEffect, useMemo, useState } from 'react';
import { AddPatientDialog } from '../components/AddPatientDialog';
import { AlertBanner } from '../components/AlertBanner';
import { ForbiddenView } from '../components/ForbiddenView';
import { Icon } from '../components/Icon';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PageHeader } from '../components/PageHeader';
import { PatientsTable } from '../components/PatientsTable';
import { useAuth } from '../context/AuthContext';
import { mapClinicalErrorToArabic } from '../lib/errors';
import {
  canAccessClinical,
  canManagePatientsAndAppointments,
} from '../lib/roles';
import { supabase } from '../lib/supabase';
import type { Patient } from '../types/database';

export function PatientsPage() {
  const { profile } = useAuth();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);

  const authorized = Boolean(profile && canAccessClinical(profile.role));
  const canAdd = Boolean(profile && canManagePatientsAndAppointments(profile.role));

  const loadPatients = useCallback(async (): Promise<void> => {
    setLoading(true);
    setErrorMessage(null);

    const { data, error } = await supabase
      .from('patients')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMessage(
        mapClinicalErrorToArabic(error, 'تعذّر تحميل قائمة المرضى.'),
      );
      setLoading(false);
      return;
    }

    setPatients(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!authorized) {
      setLoading(false);
      return;
    }
    void loadPatients();
  }, [authorized, loadPatients]);

  const filteredPatients = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return patients;

    return patients.filter((patient) => {
      const nameMatch = patient.full_name.toLowerCase().includes(query);
      const phoneMatch = (patient.phone ?? '').toLowerCase().includes(query);
      return nameMatch || phoneMatch;
    });
  }, [patients, searchQuery]);

  if (!profile) {
    return null;
  }

  if (!authorized) {
    return <ForbiddenView />;
  }

  function handlePatientCreated(created: Patient): void {
    setPatients((prev) => [created, ...prev]);
    setSuccessMessage(`تم تسجيل المريض ${created.full_name} بنجاح.`);
  }

  return (
    <section aria-labelledby="patients-heading" className="space-y-6">
      <PageHeader
        headingId="patients-heading"
        title="المرضى"
        subtitle={
          canAdd
            ? 'البحث في سجل المرضى وإضافة ملفات جديدة'
            : 'المرضى المرتبطون بمواعيدك فقط'
        }
        action={
          canAdd ? (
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
              <span>إضافة مريض</span>
            </button>
          ) : undefined
        }
      />

      <div className="relative">
        <label htmlFor="patient-search" className="sr-only">
          البحث بالاسم أو رقم الهاتف
        </label>
        <span
          className="pointer-events-none absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted"
          aria-hidden="true"
        >
          <Icon name="search" className="h-[18px] w-[18px]" />
        </span>
        <input
          id="patient-search"
          type="search"
          enterKeyHint="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="ابحث بالاسم أو رقم الهاتف..."
          className="w-full rounded-lg border border-border bg-surface py-2.5 pl-4 pr-10 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:max-w-md"
        />
      </div>

      {errorMessage && <AlertBanner variant="error" message={errorMessage} />}
      {successMessage && (
        <AlertBanner variant="success" message={successMessage} />
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <PatientsTable
          patients={filteredPatients}
          hasSearchQuery={searchQuery.trim().length > 0}
        />
      )}

      {canAdd && (
        <AddPatientDialog
          open={isAddOpen}
          createdBy={profile.id}
          onClose={() => setIsAddOpen(false)}
          onCreated={handlePatientCreated}
        />
      )}
    </section>
  );
}
