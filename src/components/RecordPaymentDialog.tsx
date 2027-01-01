import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { mapClinicalErrorToArabic } from '../lib/errors';
import {
  formatEgp,
  parseDecimalEgpInput,
  PAYMENT_METHOD_LABELS,
} from '../lib/money';
import { supabase } from '../lib/supabase';
import {
  ALL_PAYMENT_METHODS,
  type PackageRecord,
  type PaymentMethod,
  type PaymentRecord,
} from '../types/database';
import { Icon } from './Icon';

interface RecordPaymentDialogProps {
  open: boolean;
  patientId: string;
  createdBy: string;
  packages: PackageRecord[];
  onClose: () => void;
  onRecorded: (payment: PaymentRecord) => void;
}

export function RecordPaymentDialog({
  open,
  patientId,
  createdBy,
  packages,
  onClose,
  onRecorded,
}: RecordPaymentDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [amountInput, setAmountInput] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [packageId, setPackageId] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setErrorMessage(null);
      setAmountInput('');
      setMethod('cash');
      const firstActive = packages.find((p) => p.is_active);
      setPackageId(firstActive?.id ?? '');
      setNote('');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, packages]);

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

    const parsedAmount = parseDecimalEgpInput(amountInput, { allowZero: false });
    if (parsedAmount === null) {
      setErrorMessage('يرجى إدخال مبلغ صحيح أكبر من صفر (ج.م).');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase
        .from('payments')
        .insert({
          patient_id: patientId,
          package_id: packageId || null,
          amount: parsedAmount,
          method,
          note: note.trim().length > 0 ? note.trim() : null,
          created_by: createdBy,
        })
        .select('*')
        .single();

      if (error || !data) {
        setErrorMessage(
          mapClinicalErrorToArabic(error, 'تعذّر تسجيل الدفعة. يرجى المحاولة مرة أخرى.'),
        );
        return;
      }

      onRecorded(data);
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
          تسجيل دفعة جديدة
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
            htmlFor="pay-amount"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            المبلغ (ج.م)
          </label>
          <input
            id="pay-amount"
            type="text"
            inputMode="decimal"
            dir="ltr"
            required
            autoFocus
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="0.00"
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-left text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div>
          <label
            htmlFor="pay-method"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            طريقة الدفع
          </label>
          <select
            id="pay-method"
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            {ALL_PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABELS[m]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="pay-package"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            الباقة المرتبطة{' '}
            <span className="text-xs font-normal text-muted">(اختياري)</span>
          </label>
          <select
            id="pay-package"
            value={packageId}
            onChange={(e) => setPackageId(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <option value="">دفعة عامة / بدون باقة محددة</option>
            {packages.map((pkg) => (
              <option key={pkg.id} value={pkg.id}>
                {pkg.title} — {formatEgp(pkg.price)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="pay-note" className="mb-1.5 block text-sm font-medium text-ink">
            ملاحظة{' '}
            <span className="text-xs font-normal text-muted">(اختياري)</span>
          </label>
          <input
            id="pay-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="مثال: دفعة أولى"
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
            {submitting ? 'جاري التسجيل...' : 'تسجيل الدفعة'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
