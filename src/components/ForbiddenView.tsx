import { Link } from 'react-router-dom';
import { Icon } from './Icon';

export function ForbiddenView() {
  return (
    <section
      aria-labelledby="forbidden-heading"
      className="mx-auto max-w-lg py-12"
    >
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger">
          <Icon name="shield" className="h-6 w-6" />
        </div>
        <p className="text-sm font-semibold tracking-wide text-danger">403</p>
        <h1 id="forbidden-heading" className="mt-1 text-xl font-bold text-ink">
          غير مصرح بالوصول
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          لا تملك الصلاحية المطلوبة لعرض هذه الصفحة.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            to="/me"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            الانتقال إلى حسابي
          </Link>
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border bg-surface px-5 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            الرئيسية
          </Link>
        </div>
      </div>
    </section>
  );
}
