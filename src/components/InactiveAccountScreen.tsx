import { useAuth } from '../context/AuthContext';
import { Icon } from './Icon';

export function InactiveAccountScreen() {
  const { signOut } = useAuth();

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-border bg-surface p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger">
          <Icon name="shield" className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-ink">الحساب موقوف</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          تم إيقاف حسابك حالياً ولا يمكنك الوصول إلى نظام العيادة. يرجى التواصل مع
          إدارة العيادة لإعادة تفعيل الحساب.
        </p>
        <button
          type="button"
          onClick={() => void signOut()}
          className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Icon name="logout" className="h-4 w-4" />
          تسجيل الخروج
        </button>
      </div>
    </div>
  );
}
