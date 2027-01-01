import { Link } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { ReceptionHome } from '../components/ReceptionHome';
import { RoleBadge } from '../components/RoleBadge';
import { TherapistHome } from '../components/TherapistHome';
import { useAuth } from '../context/AuthContext';
import { ROLE_DASHBOARD_DESCRIPTIONS } from '../lib/roles';

export function DashboardPage() {
  const { profile } = useAuth();

  if (!profile) {
    return null;
  }

  if (profile.role === 'therapist') {
    return <TherapistHome profile={profile} />;
  }

  if (
    profile.role === 'reception' ||
    profile.role === 'owner' ||
    profile.role === 'admin'
  ) {
    return <ReceptionHome profile={profile} />;
  }

  return (
    <section aria-labelledby="dashboard-heading" className="space-y-6">
      <PageHeader
        headingId="dashboard-heading"
        title={`مرحباً، ${profile.full_name}`}
        subtitle="مركز الأهرام للعلاج الطبيعي والتأهيل"
        badge={<RoleBadge role={profile.role} />}
      />

      <div className="rounded-xl border border-border bg-surface p-6 sm:p-8">
        <p className="max-w-2xl text-sm leading-relaxed text-muted">
          {ROLE_DASHBOARD_DESCRIPTIONS[profile.role]}
        </p>

        <div className="mt-6">
          <Link
            to="/me"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            إعدادات حسابي
          </Link>
        </div>
      </div>
    </section>
  );
}
