import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { DEPARTMENT_LABELS, GENDER_LABELS } from '../lib/clinical';
import { mapClinicalErrorToArabic } from '../lib/errors';
import { supabase } from '../lib/supabase';
import {
  ALL_DEPARTMENTS,
  ALL_GENDERS,
  type Department,
  type Gender,
  type Patient,
} from '../types/database';
import { Icon } from './Icon';

interface AddPatientDialogProps {
  open: boolean;
  createdBy: string;
  onClose: () => void;
  onCreated: (patient: Patient) => void;
}

export function AddPatientDialog({
  open,
  createdBy,
  onClose,
  onCreated,
}: AddPatientDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [department, setDepartment] = useState<Department | ''>('physio');
  const [referringDoctor, setReferringDoctor] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setErrorMessage(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function resetForm(): void {
    setFullName('');
    setPhone('');
    setDateOfBirth('');
    setGender('');
    setDepartment('physio');
    setReferringDoctor('');
    setNotes('');
    setErrorMessage(null);
  }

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

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setErrorMessage('يرجى إدخال الاسم الكامل للمريض.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase
        .from('patients')
        .insert({
          full_name: trimmedName,
          phone: phone.trim().length > 0 ? phone.trim() : null,
          date_of_birth: dateOfBirth || null,
          gender: gender || null,
          department: department || null,
          referring_doctor:
            referringDoctor.trim().length > 0 ? referringDoctor.trim() : null,
          notes: notes.trim().length > 0 ? notes.trim() : null,
          created_by: createdBy,
        })
        .select('*')
        .single();

      if (error || !data) {
        setErrorMessage(
          mapClinicalErrorToArabic(
            error,
            'تعذّر إضافة المريض. يرجى المحاولة مرة أخرى.',
          ),
        );
        return;
      }

      resetForm();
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
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border border-border bg-surface p-0 text-ink"
    >
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <h1 id={titleId} className="text-lg font-bold text-ink">
          إضافة مريض جديد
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
            htmlFor="patient-full-name"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            الاسم الكامل
          </label>
          <input
            id="patient-full-name"
            name="full_name"
            type="text"
            autoComplete="name"
            enterKeyHint="next"
            required
            autoFocus
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="مثال: أحمد محمد حسن"
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="patient-phone"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              رقم الهاتف
            </label>
            <input
              id="patient-phone"
              name="phone"
              type="tel"
              dir="ltr"
              autoComplete="tel"
              enterKeyHint="next"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01XXXXXXXXX"
              className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-left text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>

          <div>
            <label
              htmlFor="patient-dob"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              تاريخ الميلاد
            </label>
            <input
              id="patient-dob"
              name="date_of_birth"
              type="date"
              dir="ltr"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-left text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="patient-gender"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              النوع
            </label>
            <select
              id="patient-gender"
              name="gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as Gender | '')}
              className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value="">غير محدد</option>
              {ALL_GENDERS.map((g) => (
                <option key={g} value={g}>
                  {GENDER_LABELS[g]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="patient-department"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              القسم
            </label>
            <select
              id="patient-department"
              name="department"
              value={department}
              onChange={(e) => setDepartment(e.target.value as Department | '')}
              className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value="">غير محدد</option>
              {ALL_DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {DEPARTMENT_LABELS[dept]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="patient-referring-doctor"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            الطبيب المحوّل{' '}
            <span className="text-xs font-normal text-muted">(اختياري)</span>
          </label>
          <input
            id="patient-referring-doctor"
            name="referring_doctor"
            type="text"
            value={referringDoctor}
            onChange={(e) => setReferringDoctor(e.target.value)}
            placeholder="مثال: د. كريم عبد الله"
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div>
          <label
            htmlFor="patient-notes"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            ملاحظات{' '}
            <span className="text-xs font-normal text-muted">(اختياري)</span>
          </label>
          <textarea
            id="patient-notes"
            name="notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="التشخيص المبدئي أو أي ملاحظات طبية..."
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
            {submitting ? 'جاري الحفظ...' : 'حفظ المريض'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
