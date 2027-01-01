import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { mapClinicalErrorToArabic } from '../lib/errors';
import { formatEgp } from '../lib/money';
import { supabase } from '../lib/supabase';
import type { PaymentRecord } from '../types/database';
import { Icon } from './Icon';

interface VoidPaymentDialogProps {
  payment: PaymentRecord | null;
  onClose: () => void;
  onVoided: (updated: PaymentRecord) => void;
}

export function VoidPaymentDialog({
  payment,
  onClose,
  onVoided,
}: VoidPaymentDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (payment && !dialog.open) {
      setReason('');
      setErrorMessage(null);
      dialog.showModal();
    } else if (!payment && dialog.open) {
      dialog.close();
    }
  }, [payment]);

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
    if (!payment) return;

    setErrorMessage(null);
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 2) {
      setErrorMessage('يرجى كتابة سبب إلغاء الدفعة.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase
        .from('payments')
        .update({
          is_void: true,
          void_reason: trimmedReason,
        })
        .eq('id', payment.id)
        .select('*')
        .single();

      if (error || !data) {
        setErrorMessage(
          mapClinicalErrorToArabic(error, 'تعذّر إلغاء الدفعة. يرجى المحاولة مرة أخرى.'),
        );
        return;
      }

      onVoided(data);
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
          إلغاء دفعة
        </h1>
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label="إغلاق"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-paper hover:text-ink disabled:opacity-50"
        >
          <Icon name="close" className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5" noValidate>
        {payment && (
          <p className="text-sm text-muted">
            سيتم إلغاء الدفعة بقيمة{' '}
            <strong className="text-ink">{formatEgp(payment.amount)}</strong> مع
            الإبقاء عليها في السجل كدفعة ملغاة.
          </p>
        )}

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
            htmlFor="void-reason"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            سبب الإلغاء
          </label>
          <input
            id="void-reason"
            type="text"
            required
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="مثال: إدخال مبلغ بالخطأ"
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-paper disabled:opacity-50"
          >
            تراجع
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg px-5 py-2 text-sm font-semibold text-danger transition-colors hover:bg-danger-soft disabled:opacity-60"
          >
            {submitting ? 'جاري الإلغاء...' : 'تأكيد الإلغاء'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
