import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { mapClinicalErrorToArabic } from '../lib/errors';
import { formatEgp, parseDecimalEgpInput } from '../lib/money';
import { supabase } from '../lib/supabase';
import type { PaymentRecord } from '../types/database';
import { Icon } from './Icon';

interface CorrectPaymentAmountDialogProps {
  payment: PaymentRecord | null;
  onClose: () => void;
  onCorrected: (updated: PaymentRecord) => void;
}

export function CorrectPaymentAmountDialog({
  payment,
  onClose,
  onCorrected,
}: CorrectPaymentAmountDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [amountInput, setAmountInput] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (payment && !dialog.open) {
      setAmountInput(String(payment.amount));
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

    const parsedAmount = parseDecimalEgpInput(amountInput, { allowZero: false });
    if (parsedAmount === null) {
      setErrorMessage('يرجى إدخال مبلغ صحيح أكبر من صفر (ج.م).');
      return;
    }

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 2) {
      setErrorMessage('يرجى كتابة سبب تعديل المبلغ.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.rpc('correct_payment_amount', {
        payment_id: payment.id,
        new_amount: parsedAmount,
        reason: trimmedReason,
      });

      if (error || !data) {
        setErrorMessage(
          mapClinicalErrorToArabic(error, 'تعذّر تعديل مبلغ الدفعة.'),
        );
        return;
      }

      onCorrected(data);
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
          تعديل مبلغ الدفعة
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
            المبلغ الحالي:{' '}
            <strong className="text-ink" dir="ltr">
              {formatEgp(payment.amount)}
            </strong>
            . سيتم حفظ التعديل في سجل المراجعة.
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
            htmlFor="correct-amount"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            المبلغ الجديد (ج.م)
          </label>
          <input
            id="correct-amount"
            type="text"
            inputMode="decimal"
            dir="ltr"
            required
            autoFocus
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-left text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div>
          <label
            htmlFor="correct-reason"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            سبب التعديل
          </label>
          <input
            id="correct-reason"
            type="text"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="مثال: تصحيح خطأ إدخال"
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
            إلغاء
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {submitting ? 'جاري الحفظ...' : 'حفظ التعديل'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
