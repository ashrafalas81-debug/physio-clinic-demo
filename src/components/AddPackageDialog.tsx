import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { getCairoTodayDateString } from '../lib/cairoTime';
import { mapClinicalErrorToArabic } from '../lib/errors';
import { parseDecimalEgpInput } from '../lib/money';
import { supabase } from '../lib/supabase';
import type { PackageRecord } from '../types/database';
import { Icon } from './Icon';

interface AddPackageDialogProps {
  open: boolean;
  patientId: string;
  createdBy: string;
  onClose: () => void;
  onCreated: (pkg: PackageRecord) => void;
}

export function AddPackageDialog({
  open,
  patientId,
  createdBy,
  onClose,
  onCreated,
}: AddPackageDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [title, setTitle] = useState('باقة جلسات');
  const [totalSessions, setTotalSessions] = useState('10');
  const [priceInput, setPriceInput] = useState('');
  const [startedAt, setStartedAt] = useState(getCairoTodayDateString);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setErrorMessage(null);
      setTitle('باقة جلسات');
      setTotalSessions('10');
      setPriceInput('');
      setStartedAt(getCairoTodayDateString());
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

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

    const trimmedTitle = title.trim() || 'باقة جلسات';
    const parsedSessions = Number.parseInt(totalSessions, 10);
    if (!Number.isInteger(parsedSessions) || parsedSessions <= 0) {
      setErrorMessage('يرجى إدخال عدد جلسات صحيح أكبر من صفر.');
      return;
    }

    const parsedPrice = parseDecimalEgpInput(priceInput, { allowZero: true });
    if (parsedPrice === null) {
      setErrorMessage('يرجى إدخال سعر صحيح بالجنيه المصري (رقمان عشريان كحد أقصى).');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase
        .from('packages')
        .insert({
          patient_id: patientId,
          title: trimmedTitle,
          total_sessions: parsedSessions,
          price: parsedPrice,
          started_at: startedAt || getCairoTodayDateString(),
          is_active: true,
          created_by: createdBy,
        })
        .select('*')
        .single();

      if (error || !data) {
        setErrorMessage(
          mapClinicalErrorToArabic(error, 'تعذّر إضافة الباقة. يرجى المحاولة مرة أخرى.'),
        );
        return;
      }

      onCreated(data);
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
          إضافة باقة جديدة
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
          <label htmlFor="pkg-title" className="mb-1.5 block text-sm font-medium text-ink">
            اسم الباقة
          </label>
          <input
            id="pkg-title"
            type="text"
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="pkg-sessions"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              عدد الجلسات
            </label>
            <input
              id="pkg-sessions"
              type="number"
              min={1}
              step={1}
              dir="ltr"
              required
              value={totalSessions}
              onChange={(e) => setTotalSessions(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-left text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>

          <div>
            <label
              htmlFor="pkg-price"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              السعر (ج.م)
            </label>
            <input
              id="pkg-price"
              type="text"
              inputMode="decimal"
              dir="ltr"
              required
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-left text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="pkg-started-at"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            تاريخ البدء
          </label>
          <input
            id="pkg-started-at"
            type="date"
            dir="ltr"
            required
            value={startedAt}
            onChange={(e) => setStartedAt(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-left text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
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
            {submitting ? 'جاري الحفظ...' : 'إضافة الباقة'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
