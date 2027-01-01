import { NavLink } from 'react-router-dom';
import {
  canAccessClinical,
  isAdminRole,
  ROLE_LABELS,
} from '../lib/roles';
import type { Profile } from '../types/database';
import { BrandLogo } from './BrandLogo';
import { Icon, type IconName } from './Icon';

interface SidebarProps {
  profile: Profile;
}

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}

export function Sidebar({ profile }: SidebarProps) {
  const showClinical = canAccessClinical(profile.role);
  const showAdmin = isAdminRole(profile.role);

  const navItems: NavItem[] = [
    { to: '/', label: 'الرئيسية', icon: 'home', end: true },
    ...(showClinical
      ? [
          { to: '/patients', label: 'المرضى', icon: 'patients' as const },
          { to: '/appointments', label: 'المواعيد', icon: 'calendar' as const },
        ]
      : []),
    ...(showAdmin
      ? [
          { to: '/money', label: 'الفلوس', icon: 'wallet' as const },
          { to: '/team', label: 'الفريق', icon: 'users' as const },
        ]
      : []),
    { to: '/me', label: 'حسابي', icon: 'user' },
  ];

  return (
    <aside
      aria-label="القائمة الرئيسية"
      className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-l md:border-border md:bg-surface"
    >
      <div className="flex h-16 items-center border-b border-border px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandLogo size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-ink">مركز الأهرام</p>
            <p className="truncate text-[11px] text-muted" dir="ltr">
              Al-Ahram Center
            </p>
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                isActive
                  ? 'bg-accent-soft font-semibold text-accent'
                  : 'text-ink hover:bg-paper'
              }`
            }
          >
            <Icon name={item.icon} className="h-5 w-5 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <footer className="border-t border-border px-4 py-4">
        <div className="rounded-lg bg-paper px-3 py-2.5">
          <p className="truncate text-sm font-semibold text-ink">
            {profile.full_name}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted">
            {ROLE_LABELS[profile.role]}
          </p>
        </div>
      </footer>
    </aside>
  );
}
