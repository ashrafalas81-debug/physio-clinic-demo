import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { BrandLogo } from '../components/BrandLogo';
import { Icon } from '../components/Icon';
import { LoadingScreen } from '../components/LoadingScreen';
import { useAuth } from '../context/AuthContext';
import { getDefaultRouteForRole } from '../lib/roles';
import { isSupabaseConfigured } from '../lib/supabase';

export function LoginPage() {
  const { user, profile, loading, signIn, enterDemo } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (loading) {
    return <LoadingScreen />;
  }

  if (user && profile && profile.is_active) {
    return <Navigate to={getDefaultRouteForRole(profile.role)} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('يرجى إدخال البريد الإلكتروني وكلمة المرور.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await signIn(trimmedEmail, password);
      if (result.error) {
        setErrorMessage(result.error);
        return;
      }

      if (result.profile) {
        navigate(getDefaultRouteForRole(result.profile.role), { replace: true });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-4 py-10">
      <main className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex items-center justify-center">
            <BrandLogo size="lg" />
          </div>
          <h1 className="text-xl font-bold text-ink">
            مركز الأهرام للعلاج الطبيعي والتأهيل
          </h1>
          <p className="mt-1 text-xs font-medium text-muted" dir="ltr">
            Al-Ahram Physiotherapy &amp; Rehabilitation
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-6 sm:p-7">
          {!isSupabaseConfigured && (
            <div
              role="status"
              className="mb-5 rounded-lg border border-border bg-paper px-3.5 py-2.5 text-xs leading-relaxed text-muted"
            >
              لم يتم ضبط متغيرات الاتصال بقاعدة البيانات بعد. أضف{' '}
              <code dir="ltr" className="font-mono text-ink">
                VITE_SUPABASE_URL
              </code>{' '}
              و{' '}
              <code dir="ltr" className="font-mono text-ink">
                VITE_SUPABASE_ANON_KEY
              </code>{' '}
              في ملف{' '}
              <code dir="ltr" className="font-mono text-ink">
                .env.local
              </code>
              .
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
            {errorMessage && (
              <AlertBanner variant="error" message={errorMessage} />
            )}

            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                البريد الإلكتروني
              </label>
              <input
                id="email"
                name="email"
                type="email"
                dir="ltr"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@alahram-physio.com"
                className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-left text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-medium text-ink"
              >
                كلمة المرور
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-border bg-surface py-2.5 pl-11 pr-3.5 text-left text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute inset-y-0 left-0 flex w-10 items-center justify-center text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <Icon
                    name={showPassword ? 'eye-off' : 'eye'}
                    className="h-[18px] w-[18px]"
                  />
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
            >
              {submitting ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول'}
            </button>
          </form>

          <div className="mt-5 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => {
                enterDemo('owner');
                navigate('/', { replace: true });
              }}
              className="inline-flex min-h-[42px] w-full items-center justify-center rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            >
              دخول تجريبي فوري (معاينة التطبيق)
            </button>
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-muted">
          يتم إنشاء الحسابات من قِبل إدارة مركز الأهرام فقط.
        </p>
      </main>
    </div>
  );
}
