import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAppointmentCompletionFeedback } from '../lib/appointmentCompletion';
import {
  formatCairoDateTime,
  formatCairoLongDate,
  formatCairoTimeRange,
  getCairoDayBoundsUtc,
  getCairoTodayDateString,
} from '../lib/cairoTime';
import { APPOINTMENT_STATUS_LABELS } from '../lib/clinical';
import { mapClinicalErrorToArabic } from '../lib/errors';
import { buildAppointmentReminderMessage } from '../lib/phone';
import { isAdminRole } from '../lib/roles';
import { supabase } from '../lib/supabase';
import {
  ALL_APPOINTMENT_STATUSES,
  type Appointment,
  type AppointmentStatus,
  type Patient,
  type Profile,
  type TherapistSummary,
} from '../types/database';
import { AlertBanner } from './AlertBanner';
import { AppointmentStatusBadge } from './AppointmentStatusBadge';
import { BookAppointmentDialog } from './BookAppointmentDialog';
import { EmptyState } from './EmptyState';
import { Icon } from './Icon';
import { LoadingSkeleton } from './LoadingSkeleton';
import { PageHeader } from './PageHeader';
import { PhoneLink } from './PhoneLink';
import { RoleBadge } from './RoleBadge';
import { UndoCompletionDialog } from './UndoCompletionDialog';
import { WhatsAppButton } from './WhatsAppButton';

interface ReceptionHomeProps {
  profile: Profile;
}

export function ReceptionHome({ profile }: ReceptionHomeProps) {
  const todayStr = getCairoTodayDateString();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [therapists, setTherapists] = useState<TherapistSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [undoTarget, setUndoTarget] = useState<Appointment | null>(null);
  const [isBookOpen, setIsBookOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const canUndo = isAdminRole(profile.role);

  const patientMap = useMemo(() => {
    const map = new Map<string, Patient>();
    for (const p of patients) {
      map.set(p.id, p);
    }
    return map;
  }, [patients]);

  const therapistMap = useMemo(() => {
    const map = new Map<string, TherapistSummary>();
    for (const t of therapists) {
      map.set(t.id, t);
    }
    return map;
  }, [therapists]);

  const loadToday = useCallback(async (): Promise<void> => {
    setLoading(true);
    setErrorMessage(null);
    const { startIso, endIso } = getCairoDayBoundsUtc(todayStr);

    const [apptRes, patientsRes, therapistsRes] = await Promise.all([
      supabase
        .from('appointments')
        .select('*')
        .gte('starts_at', startIso)
        .lt('starts_at', endIso)
        .order('starts_at', { ascending: true }),
      supabase.from('patients').select('*').order('full_name', { ascending: true }),
      supabase.rpc('list_therapists'),
    ]);

    if (apptRes.error) {
      setErrorMessage(
        mapClinicalErrorToArabic(apptRes.error, 'تعذّر تحميل جدول اليوم.'),
      );
      setLoading(false);
      return;
    }

    setAppointments(apptRes.data ?? []);
    setPatients(patientsRes.data ?? []);
    setTherapists(therapistsRes.data ?? []);
    setLoading(false);
  }, [todayStr]);

  useEffect(() => {
    void loadToday();
  }, [loadToday]);

  async function handleStatusChange(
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
    } else {
      setSuccessMessage('تم تحديث حالة الموعد.');
    }
  }

  return (
    <section aria-labelledby="reception-home-heading" className="space-y-6">
      <PageHeader
        headingId="reception-home-heading"
        title="جدول اليوم"
        subtitle={`${formatCairoLongDate(todayStr)} — جميع الأخصائيين`}
        badge={<RoleBadge role={profile.role} />}
        action={
          <button
            type="button"
            onClick={() => {
              setErrorMessage(null);
              setSuccessMessage(null);
              setIsBookOpen(true);
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Icon name="plus" className="h-[18px] w-[18px]" />
            <span>حجز موعد</span>
          </button>
        }
      />

      {errorMessage && <AlertBanner variant="error" message={errorMessage} />}
      {successMessage && (
        <AlertBanner variant="success" message={successMessage} />
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : appointments.length === 0 ? (
        <EmptyState message="لا توجد مواعيد مسجّلة اليوم لجميع الأخصائيين." />
      ) : (
        <div className="space-y-3">
          {appointments.map((appt) => {
            const patient = patientMap.get(appt.patient_id);
            const therapist = therapistMap.get(appt.therapist_id);
            const isBusy = busyId === appt.id;

            return (
              <article
                key={appt.id}
                className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-accent">
                      {formatCairoTimeRange(appt.starts_at, appt.duration_min)}
                    </span>
                    <AppointmentStatusBadge status={appt.status} />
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

                  <p className="text-xs text-muted">
                    الأخصائي: {therapist?.full_name ?? '—'}
                  </p>

                  {appt.notes && (
                    <p className="text-xs text-ink/80">{appt.notes}</p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <WhatsAppButton
                    phone={patient?.phone}
                    message={buildAppointmentReminderMessage(
                      patient?.full_name ?? '',
                      formatCairoDateTime(appt.starts_at),
                    )}
                    label="واتساب"
                    onError={(msg) => setErrorMessage(msg)}
                  />
                  {appt.status === 'completed' ? (
                    canUndo ? (
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMessage(null);
                          setSuccessMessage(null);
                          setUndoTarget(appt);
                        }}
                        className="inline-flex min-h-[38px] items-center justify-center rounded-lg px-3 py-1.5 text-xs font-semibold text-danger transition-colors hover:bg-danger-soft"
                      >
                        تراجع عن الإتمام
                      </button>
                    ) : null
                  ) : (
                    <select
                      aria-label="تغيير حالة الموعد"
                      value={appt.status}
                      disabled={isBusy}
                      onChange={(e) =>
                        void handleStatusChange(
                          appt,
                          e.target.value as AppointmentStatus,
                        )
                      }
                      className="min-h-[38px] w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-50 sm:w-auto"
                    >
                      {ALL_APPOINTMENT_STATUSES.map((statusOption) => (
                        <option key={statusOption} value={statusOption}>
                          {APPOINTMENT_STATUS_LABELS[statusOption]}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <BookAppointmentDialog
        open={isBookOpen}
        defaultDate={todayStr}
        createdBy={profile.id}
        patients={patients}
        therapists={therapists}
        onClose={() => setIsBookOpen(false)}
        onBooked={() => {
          setSuccessMessage('تم حجز الموعد بنجاح.');
          void loadToday();
        }}
      />

      {canUndo && (
        <UndoCompletionDialog
          appointment={undoTarget}
          onClose={() => setUndoTarget(null)}
          onUndone={(updated) => {
            setAppointments((prev) =>
              prev.map((row) => (row.id === updated.id ? updated : row)),
            );
            setSuccessMessage(
              'تم التراجع عن إتمام الموعد وحذف الجلسة وإعادة رصيد الباقة.',
            );
          }}
        />
      )}
    </section>
  );
}
