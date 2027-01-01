import { useEffect, useState, type FormEvent } from 'react';
import { AlertBanner } from '../components/AlertBanner';
import { Icon } from '../components/Icon';
import { PageHeader } from '../components/PageHeader';
import { RoleBadge } from '../components/RoleBadge';
import { useAuth } from '../context/AuthContext';
import { mapProfileUpdateErrorToArabic } from '../lib/errors';
import { supabase } from '../lib/supabase';

export function ProfilePage() {
  const { user, profile, refreshProfile, signOut } = useAuth();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name);
      setPhone(profile.phone ?? '');
    }
  }, [profile]);

  if (!profile) {
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!profile) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2) {
      setErrorMessage('يرجى إدخال الاسم الكامل.');
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: trimmedName,
          phone: trimmedPhone.length > 0 ? trimmedPhone : null,
        })
        .eq('id', profile.id);

      if (error) {
        setErrorMessage(mapProfileUpdateErrorToArabic(error.message));
        return;
      }

      await refreshProfile();
      setSuccessMessage('تم حفظ التعديلات بنجاح.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut(): Promise<void> {
    setSigningOut(true);
    await signOut();
  }

  return (
    <section aria-labelledby="profile-heading" className="mx-auto max-w-xl space-y-6">
      <PageHeader
        headingId="profile-heading"
        title="حسابي"
        subtitle="عرض وتحديث بياناتك الشخصية في مركز الأهرام"
      />

      <div className="rounded-xl border border-border bg-surface p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <p className="text-base font-semibold text-ink">{profile.full_name}</p>
            {user?.email && (
              <p dir="ltr" className="mt-0.5 text-right text-xs text-muted">
                {user.email}
              </p>
            )}
          </div>
          <RoleBadge role={profile.role} />
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
          {errorMessage && <AlertBanner variant="error" message={errorMessage} />}
          {successMessage && (
            <AlertBanner variant="success" message={successMessage} />
          )}

          <div>
            <label
              htmlFor="profile-full-name"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              الاسم الكامل
            </label>
            <input
              id="profile-full-name"
              name="full_name"
              type="text"
              autoComplete="name"
              enterKeyHint="next"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>

          <div>
            <label
              htmlFor="profile-phone"
              className="mb-1.5 block text-sm font-medium text-ink"
            >
              رقم الهاتف
            </label>
            <input
              id="profile-phone"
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

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60 sm:w-auto"
            >
              {saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-xl border border-border bg-surface p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-ink">تسجيل الخروج</h2>
            <p className="mt-0.5 text-xs text-muted">
              إنهاء الجلسة الحالية على هذا الجهاز
            </p>
          </div>
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-danger transition-colors hover:bg-danger-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
          >
            <Icon name="logout" className="h-[18px] w-[18px]" />
            <span>{signingOut ? 'جاري تسجيل الخروج...' : 'تسجيل الخروج'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
