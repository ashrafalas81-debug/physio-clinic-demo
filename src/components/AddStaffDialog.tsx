import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { mapEdgeFunctionErrorToArabic } from '../lib/errors';
import { getAssignableRoles, ROLE_LABELS } from '../lib/roles';
import { supabase } from '../lib/supabase';
import type {
  CreateStaffErrorResponse,
  CreateStaffPayload,
  CreateStaffSuccessResponse,
  Profile,
  StaffRole,
} from '../types/database';
import { Icon } from './Icon';

interface AddStaffDialogProps {
  open: boolean;
  callerRole: StaffRole;
  onClose: () => void;
  onCreated: (profile: Profile) => void;
}

export function AddStaffDialog({
  open,
  callerRole,
  onClose,
  onCreated,
}: AddStaffDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const assignableRoles = getAssignableRoles(callerRole);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<StaffRole>('therapist');
  const [phone, setPhone] = useState('');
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
    setEmail('');
    setPassword('');
    setShowPassword(false);
    setRole('therapist');
    setPhone('');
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
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2) {
      setErrorMessage('يرجى إدخال الاسم الكامل للموظف.');
      return;
    }

    if (!trimmedEmail) {
      setErrorMessage('يرجى إدخال البريد الإلكتروني.');
      return;
    }

    if (password.length < 8) {
      setErrorMessage('يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.');
      return;
    }

    setSubmitting(true);

    try {
      const payload: CreateStaffPayload = {
        full_name: trimmedName,
        email: trimmedEmail,
        password,
        role,
        ...(trimmedPhone ? { phone: trimmedPhone } : {}),
      };

      const { data, error } = await supabase.functions.invoke<
        CreateStaffSuccessResponse | CreateStaffErrorResponse
      >('admin-create-user', {
        body: payload,
      });

      if (error) {
        let code: string | undefined;
        try {
          const responseContext = (error as { context?: Response }).context;
          if (responseContext) {
            const parsed = (await responseContext.json()) as Partial<CreateStaffErrorResponse>;
            code = parsed.code;
          }
        } catch {
          code = undefined;
        }
        setErrorMessage(mapEdgeFunctionErrorToArabic(code));
        return;
      }

      if (!data || !('profile' in data)) {
        const errCode = data && 'code' in data ? data.code : undefined;
        setErrorMessage(mapEdgeFunctionErrorToArabic(errCode));
        return;
      }

      resetForm();
      onCreated(data.profile);
      onClose();
    } catch {
      setErrorMessage('تعذّر الاتصال بالخادم. يرجى المحاولة مرة أخرى.');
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
          إضافة موظف جديد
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
            htmlFor="staff-full-name"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            الاسم الكامل
          </label>
          <input
            id="staff-full-name"
            name="full_name"
            type="text"
            autoComplete="name"
            enterKeyHint="next"
            required
            autoFocus
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="مثال: د. سارة محمود"
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div>
          <label
            htmlFor="staff-email"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            البريد الإلكتروني
          </label>
          <input
            id="staff-email"
            name="email"
            type="email"
            dir="ltr"
            spellCheck={false}
            autoComplete="off"
            enterKeyHint="next"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@clinic.com"
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-left text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div>
          <label
            htmlFor="staff-password"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            كلمة المرور المؤقتة
          </label>
          <div className="relative">
            <input
              id="staff-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              dir="ltr"
              autoComplete="new-password"
              enterKeyHint="next"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="8 أحرف على الأقل"
              className="w-full rounded-lg border border-border bg-surface py-2.5 pl-11 pr-3.5 text-left text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              className="absolute inset-y-0 left-0 flex w-10 items-center justify-center text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Icon name={showPassword ? 'eye-off' : 'eye'} className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="staff-role"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            الدور الوظيفي
          </label>
          <select
            id="staff-role"
            name="role"
            value={role}
            onChange={(e) => setRole(e.target.value as StaffRole)}
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            {assignableRoles.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="staff-phone"
            className="mb-1.5 block text-sm font-medium text-ink"
          >
            رقم الهاتف <span className="text-xs font-normal text-muted">(اختياري)</span>
          </label>
          <input
            id="staff-phone"
            name="phone"
            type="tel"
            dir="ltr"
            autoComplete="tel"
            enterKeyHint="done"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="01XXXXXXXXX"
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-left text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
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
            {submitting ? 'جاري الإنشاء...' : 'إضافة الموظف'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
