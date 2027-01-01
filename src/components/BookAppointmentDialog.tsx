import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  cairoDateTimeToUtcIso,
  formatCairoTimeRange,
  getCairoDayBoundsUtc,
  rangesOverlap,
} from '../lib/cairoTime';
import { DURATION_OPTIONS } from '../lib/clinical';
import { mapClinicalErrorToArabic } from '../lib/errors';
import { supabase } from '../lib/supabase';
import type {
  Appointment,
  Patient,
  PatientSessionBalance,
  TherapistSummary,
} from '../types/database';
import { Icon } from './Icon';
import { PackageBalanceBadge } from './PackageBalanceBadge';

interface BookedSlot {
  id: string;
  starts_at: string;
  duration_min: number;
  status: string;
}

interface BookAppointmentDialogProps {
  open: boolean;
  defaultDate: string;
  defaultTherapistId?: string;
  createdBy: string;
  patients: Patient[];
  therapists: TherapistSummary[];
  onClose: () => void;
  onBooked: (appointment: Appointment) => void;
}

export function BookAppointmentDialog({
  open,
  defaultDate,
  defaultTherapistId = '',
  createdBy,
  patients,
  therapists,
  onClose,
  onBooked,
}: BookAppointmentDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const activePatients = useMemo(
    () => patients.filter((p) => p.is_active),
    [patients],
  );
  const activeTherapists = useMemo(
    () => therapists.filter((t) => t.is_active),
    [therapists],
  );

  const [patientId, setPatientId] = useState('');
  const [therapistId, setTherapistId] = useState(defaultTherapistId);
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState('10:00');
  const [durationMin, setDurationMin] = useState<number>(45);
  const [notes, setNotes] = useState('');
  const [bookedSlots, setBookedSlots] = useState<BookedSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [patientBalance, setPatientBalance] = useState<
    PatientSessionBalance | undefined
  >(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !patientId) {
      setPatientBalance(undefined);
      return;
    }

    let cancelled = false;
    void supabase
      .rpc('get_patient_session_balances', { p_patient_ids: [patientId] })
      .then(({ data }) => {
        if (!cancelled) {
          setPatientBalance(data?.[0]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, patientId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setErrorMessage(null);
      setDate(defaultDate);
      setTherapistId(
        defaultTherapistId || activeTherapists[0]?.id || '',
      );
      setPatientId(activePatients[0]?.id || '');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, defaultDate, defaultTherapistId, activeTherapists, activePatients]);

  // Fetch selected therapist's booked slots for the selected Cairo day
  useEffect(() => {
    if (!open || !therapistId || !date) {
      setBookedSlots([]);
      return;
    }

    let cancelled = false;

    async function fetchSlots(): Promise<void> {
      setLoadingSlots(true);
      const { startIso, endIso } = getCairoDayBoundsUtc(date);

      const { data, error } = await supabase
        .from('appointments')
        .select('id, starts_at, duration_min, status')
        .eq('therapist_id', therapistId)
        .neq('status', 'cancelled')
        .gte('starts_at', startIso)
        .lt('starts_at', endIso)
        .order('starts_at', { ascending: true });

      if (!cancelled) {
        setBookedSlots(error ? [] : (data ?? []));
        setLoadingSlots(false);
      }
    }

    void fetchSlots();

    return () => {
      cancelled = true;
    };
  }, [open, therapistId, date]);

  const proposedRange = useMemo(() => {
    if (!date || !time) return null;
    try {
      const startIso = cairoDateTimeToUtcIso(date, time);
      const startMs = new Date(startIso).getTime();
      if (Number.isNaN(startMs)) return null;
      return {
        startIso,
        startMs,
        endMs: startMs + durationMin * 60000,
      };
    } catch {
      return null;
    }
  }, [date, time, durationMin]);

  const conflictingSlotIds = useMemo(() => {
    const ids = new Set<string>();
    if (!proposedRange) return ids;

    for (const slot of bookedSlots) {
      const slotStart = new Date(slot.starts_at).getTime();
      const slotEnd = slotStart + slot.duration_min * 60000;
      if (rangesOverlap(proposedRange.startMs, proposedRange.endMs, slotStart, slotEnd)) {
        ids.add(slot.id);
      }
    }
    return ids;
  }, [bookedSlots, proposedRange]);

  function handleDialogClose(): void {
    if (dialogRef.current) {
      dialogRef.current.returnValue = '';
    }
    if (!submitting) {
      onClose();
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setErrorMessage(null);

    if (!patientId) {
      setErrorMessage('يرجى اختيار المريض.');
      return;
    }
    if (!therapistId) {
      setErrorMessage('يرجى اختيار الأخصائي.');
      return;
    }
    if (!date || !time || !proposedRange) {
      setErrorMessage('يرجى تحديد التاريخ والوقت بشكل صحيح.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase
        .from('appointments')
        .insert({
          patient_id: patientId,
          therapist_id: therapistId,
          starts_at: proposedRange.startIso,
          duration_min: durationMin,
          status: 'scheduled',
          notes: notes.trim().length > 0 ? notes.trim() : null,
          created_by: createdBy,
        })
        .select('*')
        .single();

      if (error || !data) {
        setErrorMessage(
          mapClinicalErrorToArabic(
            error,
            'تعذّر حجز الموعد. يرجى المحاولة مرة أخرى.',
          ),
        );
        return;
      }

      setNotes('');
      onBooked(data);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleDialogClose}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border border-border bg-surface p-0 text-ink"
    >
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <h1 id={titleId} className="text-lg font-bold text-ink">
          حجز موعد جديد
        </h1>
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label="إغلاق"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-paper hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
        >
          <Icon name="close" className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5" noValidate>
        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
          >
            {errorMessage}
          </div>
        )}

        <div>
          <label
            htmlFor="appt-patient"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            المريض
          </label>
          <select
            id="appt-patient"
            required
            autoFocus
            value={patientId}
            onChange={(e) => setPatientId(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <option value="">اختر المريض</option>
            {activePatients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
                {p.phone ? ` (${p.phone})` : ''}
              </option>
            ))}
          </select>
          {patientId && patientBalance && (
            <div className="mt-2 flex items-center gap-2">
              <PackageBalanceBadge balance={patientBalance} showPositive />
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="appt-therapist"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            الأخصائي
          </label>
          <select
            id="appt-therapist"
            required
            value={therapistId}
            onChange={(e) => setTherapistId(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <option value="">اختر الأخصائي</option>
            {activeTherapists.map((t) => (
              <option key={t.id} value={t.id}>
                {t.full_name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="appt-date"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              التاريخ
            </label>
            <input
              id="appt-date"
              type="date"
              dir="ltr"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-left text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>

          <div>
            <label
              htmlFor="appt-time"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              الوقت (توقيت القاهرة)
            </label>
            <input
              id="appt-time"
              type="time"
              dir="ltr"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-left text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>

          <div>
            <label
              htmlFor="appt-duration"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              المدة
            </label>
            <select
              id="appt-duration"
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              className="w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              {DURATION_OPTIONS.map((mins) => (
                <option key={mins} value={mins}>
                  {mins} دقيقة
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Therapist's booked slots for this day so clashes are obvious before saving */}
        {therapistId && date && (
          <div className="rounded-lg border border-border bg-paper p-3.5">
            <p className="text-xs font-semibold text-ink">
              المواعيد المحجوزة للأخصائي في هذا اليوم:
            </p>
            {loadingSlots ? (
              <p className="mt-2 text-xs text-muted">جاري التحقق من الجدول...</p>
            ) : bookedSlots.length === 0 ? (
              <p className="mt-1.5 text-xs text-muted">
                لا توجد مواعيد محجوزة في هذا اليوم.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {bookedSlots.map((slot) => {
                  const isClash = conflictingSlotIds.has(slot.id);
                  return (
                    <span
                      key={slot.id}
                      className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium ${
                        isClash
                          ? 'border border-danger-border bg-danger-soft text-danger'
                          : 'border border-border bg-surface text-ink'
                      }`}
                    >
                      {formatCairoTimeRange(slot.starts_at, slot.duration_min)}
                    </span>
                  );
                })}
              </div>
            )}

            {conflictingSlotIds.size > 0 && (
              <p className="mt-2 text-xs font-medium text-danger">
                تنبيه: الوقت المختار يتعارض مع موعد محجوز مسبقاً لهذا الأخصائي.
              </p>
            )}
          </div>
        )}

        <div>
          <label
            htmlFor="appt-notes"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            ملاحظات{' '}
            <span className="text-xs font-normal text-muted">(اختياري)</span>
          </label>
          <textarea
            id="appt-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="أي تفاصيل إضافية عن الجلسة..."
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
          >
            {submitting ? 'جاري الحجز...' : 'تأكيد الحجز'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
