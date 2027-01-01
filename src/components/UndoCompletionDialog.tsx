import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { mapClinicalErrorToArabic } from '../lib/errors';
import { supabase } from '../lib/supabase';
import type { Appointment } from '../types/database';
import { AlertBanner } from './AlertBanner';
import { Icon } from './Icon';

interface UndoCompletionDialogProps {
  appointment: Appointment | null;
  onClose: () => void;
  onUndone: (updated: Appointment) => void;
}

export function UndoCompletionDialog({
  appointment,
  onClose,
  onUndone,
}: UndoCompletionDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [targetStatus, setTargetStatus] = useState<'scheduled' | 'cancelled'>(
    'scheduled',
  );
  const [hasSessionNotes, setHasSessionNotes] = useState(false);
  const [checkingNotes, setCheckingNotes] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (appointment && !dialog.open) {
      setTargetStatus('scheduled');
      setErrorMessage(null);
      setHasSessionNotes(false);
      dialog.showModal();
    } else if (!appointment && dialog.open) {
      dialog.close();
    }
  }, [appointment]);

  useEffect(() => {
    if (!appointment) return;

    let cancelled = false;
    setCheckingNotes(true);

    void supabase
      .from('sessions')
      .select('notes')
      .eq('appointment_id', appointment.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) {
          setHasSessionNotes(Boolean(data?.notes && data.notes.trim().length > 0));
          setCheckingNotes(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [appointment]);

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
    if (!appointment) return;

    setErrorMessage(null);
    setSubmitting(true);

    try {
      const { data, error } = await supabase.rpc('undo_appointment_completion', {
        p_appointment_id: appointment.id,
        p_new_status: targetStatus,
      });

      if (error || !data) {
        setErrorMessage(
          mapClinicalErrorToArabic(error, 'تعذّر التراجع عن إتمام الموعد.'),
        );
        return;
      }

      onUndone(data);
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
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-border bg-surface p-0 text-ink"
    >
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <h1 id={titleId} className="text-lg font-bold text-ink">
          التراجع عن إتمام الموعد
        </h1>
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label="إغلاق"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-paper hover:text-ink disabled:opacity-50"
        >
          <Icon name="close" className="h-[18px] w-[18px]" />
        </button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
        <p className="text-sm leading-relaxed text-muted">
          سيؤدي التراجع عن إتمام هذا الموعد إلى حذف سجل الجلسة المرتبط به وإعادة
          الجلسة إلى رصيد الباقة تلقائياً.
        </p>

        {!checkingNotes && hasSessionNotes && (
          <AlertBanner
            variant="warning"
            message="تنبيه: تحتوي هذه الجلسة على ملاحظات مسجّلة. التراجع عن الإتمام سيحذف الجلسة وملاحظاتها نهائياً."
          />
        )}

        {errorMessage && <AlertBanner variant="error" message={errorMessage} />}

        <div>
          <label
            htmlFor="undo-target-status"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            الحالة الجديدة للموعد
          </label>
          <select
            id="undo-target-status"
            value={targetStatus}
            onChange={(e) =>
              setTargetStatus(e.target.value as 'scheduled' | 'cancelled')
            }
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <option value="scheduled">مجدول</option>
            <option value="cancelled">ملغي</option>
          </select>
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-paper disabled:opacity-50"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={submitting || checkingNotes}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg px-5 py-2 text-sm font-semibold text-danger transition-colors hover:bg-danger-soft disabled:opacity-60"
          >
            {submitting ? 'جاري التراجع...' : 'تأكيد التراجع'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
