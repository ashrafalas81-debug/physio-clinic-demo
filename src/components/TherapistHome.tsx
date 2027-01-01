import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAppointmentCompletionFeedback } from '../lib/appointmentCompletion';
import {
  formatCairoLongDate,
  formatCairoTimeRange,
  getCairoDayBoundsUtc,
  getCairoTodayDateString,
} from '../lib/cairoTime';
import { mapClinicalErrorToArabic } from '../lib/errors';
import { supabase } from '../lib/supabase';
import type {
  Appointment,
  AppointmentStatus,
  Patient,
  PatientSessionBalance,
  Profile,
} from '../types/database';
import { AlertBanner } from './AlertBanner';
import { AppointmentStatusBadge } from './AppointmentStatusBadge';
import { EmptyState } from './EmptyState';
import { LoadingSkeleton } from './LoadingSkeleton';
import { PackageBalanceBadge } from './PackageBalanceBadge';
import { PageHeader } from './PageHeader';
import { PhoneLink } from './PhoneLink';
import { RoleBadge } from './RoleBadge';

interface TherapistHomeProps {
  profile: Profile;
}

export function TherapistHome({ profile }: TherapistHomeProps) {
  const todayStr = getCairoTodayDateString();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [balances, setBalances] = useState<PatientSessionBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const patientMap = useMemo(() => {
    const map = new Map<string, Patient>();
    for (const p of patients) {
      map.set(p.id, p);
    }
    return map;
  }, [patients]);

  const balanceMap = useMemo(() => {
    const map = new Map<string, PatientSessionBalance>();
    for (const b of balances) {
      map.set(b.patient_id, b);
    }
    return map;
  }, [balances]);

  const refreshBalances = useCallback(async (patientIds: string[]): Promise<void> => {
    if (patientIds.length === 0) {
      setBalances([]);
      return;
    }
    const { data } = await supabase.rpc('get_patient_session_balances', {
      p_patient_ids: patientIds,
    });
    if (data) {
      setBalances(data);
    }
  }, []);

  const loadToday = useCallback(async (): Promise<void> => {
    setLoading(true);
    setErrorMessage(null);
    const { startIso, endIso } = getCairoDayBoundsUtc(todayStr);

    const [apptRes, patientsRes] = await Promise.all([
      supabase
        .from('appointments')
        .select('*')
        .eq('therapist_id', profile.id)
        .gte('starts_at', startIso)
        .lt('starts_at', endIso)
        .order('starts_at', { ascending: true }),
      supabase.from('patients').select('*'),
    ]);

    if (apptRes.error) {
      setErrorMessage(
        mapClinicalErrorToArabic(apptRes.error, 'تعذّر تحميل مواعيد اليوم.'),
      );
      setLoading(false);
      return;
    }

    const loadedAppts = apptRes.data ?? [];
    setAppointments(loadedAppts);
    setPatients(patientsRes.data ?? []);

    const uniquePatientIds = Array.from(
      new Set(loadedAppts.map((a) => a.patient_id)),
    );
    await refreshBalances(uniquePatientIds);
    setLoading(false);
  }, [profile.id, todayStr, refreshBalances]);

  useEffect(() => {
    void loadToday();
  }, [loadToday]);

  async function handleQuickStatus(
    appointment: Appointment,
    nextStatus: AppointmentStatus,
  ): Promise<void> {
    if (appointment.status === nextStatus) return;

    setBusyId(appointment.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { data, error } = await supabase
      .from('appointments')
      .update({ status: nextStatus })
      .eq('id', appointment.id)
      .select('*')
      .single();

    setBusyId(null);

    if (error || !data) {
      setErrorMessage(
        mapClinicalErrorToArabic(error, 'تعذّر تحديث حالة الموعد.'),
      );
      return;
    }

    setAppointments((prev) =>
      prev.map((row) => (row.id === data.id ? data : row)),
    );

    if (nextStatus === 'completed') {
      const feedback = await getAppointmentCompletionFeedback(
        data.id,
        data.patient_id,
      );
      setSuccessMessage(feedback.message);
      const uniqueIds = Array.from(
        new Set(appointments.map((a) => a.patient_id)),
      );
      await refreshBalances(uniqueIds);
    } else {
      setSuccessMessage('تم تحديث حالة الموعد.');
    }
  }

  return (
    <section aria-labelledby="therapist-home-heading" className="space-y-6">
      <PageHeader
        headingId="therapist-home-heading"
        title="مواعيد اليوم"
        subtitle={formatCairoLongDate(todayStr)}
        badge={<RoleBadge role={profile.role} />}
      />

      {errorMessage && <AlertBanner variant="error" message={errorMessage} />}
      {successMessage && (
        <AlertBanner variant="success" message={successMessage} />
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : appointments.length === 0 ? (
        <EmptyState message="لا توجد مواعيد مجدولة لك اليوم." />
      ) : (
        <div className="space-y-3">
          {appointments.map((appt) => {
            const patient = patientMap.get(appt.patient_id);
            const patientBalance = balanceMap.get(appt.patient_id);
            const isBusy = busyId === appt.id;
            const isCancelled = appt.status === 'cancelled';

            return (
              <article
                key={appt.id}
                className="rounded-xl border border-border bg-surface p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-ink">
                        {formatCairoTimeRange(appt.starts_at, appt.duration_min)}
                      </span>
                      <AppointmentStatusBadge status={appt.status} />
                      <PackageBalanceBadge balance={patientBalance} />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                      <Link
                        to={`/patients/${appt.patient_id}`}
                        className="font-semibold text-ink transition-colors hover:text-accent"
                      >
                        {patient?.full_name ?? 'ملف المريض'}
                      </Link>
                      {patient?.phone && <PhoneLink phone={patient.phone} />}
                    </div>

                    {appt.notes && (
                      <p className="text-xs text-muted">{appt.notes}</p>
                    )}
                  </div>

                  {!isCancelled && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={isBusy || appt.status === 'arrived'}
                        onClick={() => void handleQuickStatus(appt, 'arrived')}
                        className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-paper disabled:opacity-50"
                      >
                        حضر
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || appt.status === 'completed'}
                        onClick={() => void handleQuickStatus(appt, 'completed')}
                        className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-paper disabled:opacity-50"
                      >
                        مكتملة
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || appt.status === 'no_show'}
                        onClick={() => void handleQuickStatus(appt, 'no_show')}
                        className="inline-flex min-h-[38px] items-center justify-center rounded-lg px-3 py-1.5 text-xs font-semibold text-danger transition-colors hover:bg-danger-soft disabled:opacity-50"
                      >
                        لم يحضر
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
