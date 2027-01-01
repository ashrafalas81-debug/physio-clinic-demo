import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { AppointmentStatusBadge } from '../components/AppointmentStatusBadge';
import { BookAppointmentDialog } from '../components/BookAppointmentDialog';
import { EmptyState } from '../components/EmptyState';
import { ForbiddenView } from '../components/ForbiddenView';
import { Icon } from '../components/Icon';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PageHeader } from '../components/PageHeader';
import { PhoneLink } from '../components/PhoneLink';
import { UndoCompletionDialog } from '../components/UndoCompletionDialog';
import { WhatsAppButton } from '../components/WhatsAppButton';
import { useAuth } from '../context/AuthContext';
import { getAppointmentCompletionFeedback } from '../lib/appointmentCompletion';
import {
  addDaysToDateString,
  formatCairoDateTime,
  formatCairoLongDate,
  formatCairoShortDate,
  formatCairoTimeRange,
  getCairoDateString,
  getCairoDayBoundsUtc,
  getCairoTodayDateString,
  getCairoWeekDates,
} from '../lib/cairoTime';
import { APPOINTMENT_STATUS_LABELS } from '../lib/clinical';
import { mapClinicalErrorToArabic } from '../lib/errors';
import { buildAppointmentReminderMessage } from '../lib/phone';
import {
  canAccessClinical,
  canManagePatientsAndAppointments,
  isAdminRole,
} from '../lib/roles';
import { supabase } from '../lib/supabase';
import {
  ALL_APPOINTMENT_STATUSES,
  type Appointment,
  type AppointmentStatus,
  type Patient,
  type TherapistSummary,
} from '../types/database';

type ViewMode = 'day' | 'week';

export function AppointmentsPage() {
  const { profile } = useAuth();

  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [selectedDate, setSelectedDate] = useState<string>(
    getCairoTodayDateString,
  );
  const [therapistFilter, setTherapistFilter] = useState<string>('');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [therapists, setTherapists] = useState<TherapistSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [undoTarget, setUndoTarget] = useState<Appointment | null>(null);
  const [isBookOpen, setIsBookOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const authorized = Boolean(profile && canAccessClinical(profile.role));
  const canBook = Boolean(
    profile && canManagePatientsAndAppointments(profile.role),
  );
  const canUndo = Boolean(profile && isAdminRole(profile.role));

  const weekDates = useMemo(
    () => getCairoWeekDates(selectedDate),
    [selectedDate],
  );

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

  // Load reference lists (patients & therapists)
  useEffect(() => {
    if (!authorized) return;

    async function loadReferences(): Promise<void> {
      const [patientsRes, therapistsRes] = await Promise.all([
        supabase.from('patients').select('*').order('full_name', { ascending: true }),
        supabase.rpc('list_therapists'),
      ]);

      if (patientsRes.data) {
        setPatients(patientsRes.data);
      }
      if (therapistsRes.data) {
        setTherapists(therapistsRes.data);
      }
    }

    void loadReferences();
  }, [authorized]);

  const loadAppointments = useCallback(async (): Promise<void> => {
    setLoading(true);
    setErrorMessage(null);

    const rangeStart =
      viewMode === 'day'
        ? getCairoDayBoundsUtc(selectedDate).startIso
        : getCairoDayBoundsUtc(weekDates[0] ?? selectedDate).startIso;

    const rangeEnd =
      viewMode === 'day'
        ? getCairoDayBoundsUtc(selectedDate).endIso
        : getCairoDayBoundsUtc(weekDates[6] ?? selectedDate).endIso;

    let query = supabase
      .from('appointments')
      .select('*')
      .gte('starts_at', rangeStart)
      .lt('starts_at', rangeEnd)
      .order('starts_at', { ascending: true });

    if (canBook && therapistFilter) {
      query = query.eq('therapist_id', therapistFilter);
    }

    const { data, error } = await query;

    if (error) {
      setErrorMessage(
        mapClinicalErrorToArabic(error, 'تعذّر تحميل المواعيد.'),
      );
      setLoading(false);
      return;
    }

    setAppointments(data ?? []);
    setLoading(false);
  }, [viewMode, selectedDate, weekDates, canBook, therapistFilter]);

  useEffect(() => {
    if (!authorized) {
      setLoading(false);
      return;
    }
    void loadAppointments();
  }, [authorized, loadAppointments]);

  const appointmentsByDate = useMemo(() => {
    const grouped = new Map<string, Appointment[]>();
    for (const appt of appointments) {
      const dateKey = getCairoDateString(appt.starts_at);
      const list = grouped.get(dateKey) ?? [];
      list.push(appt);
      grouped.set(dateKey, list);
    }
    return grouped;
  }, [appointments]);

  if (!profile) {
    return null;
  }

  if (!authorized) {
    return <ForbiddenView />;
  }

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

  function handleStepDate(direction: -1 | 1): void {
    const delta = viewMode === 'day' ? direction : direction * 7;
    setSelectedDate((prev) => addDaysToDateString(prev, delta));
  }

  function handleBooked(): void {
    setSuccessMessage('تم حجز الموعد بنجاح.');
    void loadAppointments();
  }

  function renderAppointmentCard(appt: Appointment) {
    const patient = patientMap.get(appt.patient_id);
    const therapist = therapistMap.get(appt.therapist_id);
    const isBusy = busyId === appt.id;

    return (
      <div
        key={appt.id}
        className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-accent">
              {formatCairoTimeRange(appt.starts_at, appt.duration_min)}
            </span>
            <AppointmentStatusBadge status={appt.status} />
            <span className="text-xs text-muted">({appt.duration_min} دقيقة)</span>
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

          {canBook && therapist && (
            <p className="text-xs text-muted">الأخصائي: {therapist.full_name}</p>
          )}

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
                void handleStatusChange(appt, e.target.value as AppointmentStatus)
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
      </div>
    );
  }

  return (
    <section aria-labelledby="appointments-heading" className="space-y-6">
      <PageHeader
        headingId="appointments-heading"
        title="المواعيد"
        subtitle={
          viewMode === 'day'
            ? formatCairoLongDate(selectedDate)
            : `${formatCairoShortDate(weekDates[0] ?? selectedDate)} — ${formatCairoShortDate(weekDates[6] ?? selectedDate)}`
        }
        action={
          canBook ? (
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
          ) : undefined
        }
      />

      {/* Controls: Day/Week toggle, Date Navigation, Therapist Filter */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="طريقة العرض"
            className="inline-flex rounded-lg border border-border bg-paper p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode('day')}
              aria-pressed={viewMode === 'day'}
              className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'day'
                  ? 'bg-accent text-white'
                  : 'text-muted hover:text-ink'
              }`}
            >
              يوم
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              aria-pressed={viewMode === 'week'}
              className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === 'week'
                  ? 'bg-accent text-white'
                  : 'text-muted hover:text-ink'
              }`}
            >
              أسبوع
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleStepDate(-1)}
              aria-label={viewMode === 'day' ? 'اليوم السابق' : 'الأسبوع السابق'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-ink transition-colors hover:bg-paper"
            >
              <Icon name="chevron-right" className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(getCairoTodayDateString())}
              className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-paper"
            >
              اليوم
            </button>
            <button
              type="button"
              onClick={() => handleStepDate(1)}
              aria-label={viewMode === 'day' ? 'اليوم التالي' : 'الأسبوع التالي'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-ink transition-colors hover:bg-paper"
            >
              <Icon name="chevron-left" className="h-4 w-4" />
            </button>
          </div>

          <input
            type="date"
            dir="ltr"
            aria-label="اختر التاريخ"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) {
                setSelectedDate(e.target.value);
              }
            }}
            className="min-h-[36px] rounded-lg border border-border bg-surface px-2.5 py-1 text-left text-xs text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        {canBook && (
          <div className="flex items-center gap-2">
            <label htmlFor="therapist-filter" className="shrink-0 text-xs font-medium text-muted">
              الأخصائي:
            </label>
            <select
              id="therapist-filter"
              value={therapistFilter}
              onChange={(e) => setTherapistFilter(e.target.value)}
              className="min-h-[38px] w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:w-52"
            >
              <option value="">جميع الأخصائيين</option>
              {therapists.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.full_name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {errorMessage && <AlertBanner variant="error" message={errorMessage} />}
      {successMessage && (
        <AlertBanner variant="success" message={successMessage} />
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : viewMode === 'day' ? (
        appointments.length === 0 ? (
          <EmptyState message="لا توجد مواعيد مسجّلة في هذا اليوم." />
        ) : (
          <div className="space-y-3">
            {appointments.map((appt) => renderAppointmentCard(appt))}
          </div>
        )
      ) : (
        <div className="space-y-5">
          {weekDates.map((dateStr) => {
            const dayAppointments = appointmentsByDate.get(dateStr) ?? [];
            const isToday = dateStr === getCairoTodayDateString();
            return (
              <div key={dateStr} className="space-y-2.5">
                <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
                  <span>{formatCairoLongDate(dateStr)}</span>
                  {isToday && (
                    <span className="rounded bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">
                      اليوم
                    </span>
                  )}
                </h2>
                {dayAppointments.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border bg-surface/60 px-4 py-3 text-xs text-muted">
                    لا توجد مواعيد في هذا اليوم.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {dayAppointments.map((appt) => renderAppointmentCard(appt))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {canBook && (
        <BookAppointmentDialog
          open={isBookOpen}
          defaultDate={selectedDate}
          defaultTherapistId={therapistFilter}
          createdBy={profile.id}
          patients={patients}
          therapists={therapists}
          onClose={() => setIsBookOpen(false)}
          onBooked={handleBooked}
        />
      )}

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
