import { NavLink } from 'react-router-dom';
import {
  canAccessClinical,
  isAdminRole,
  ROLE_LABELS,
} from '../lib/roles';
import type { Profile } from '../types/database';
import { BrandLogo } from './BrandLogo';
import { Icon, type IconName } from './Icon';

interface MobileNavProps {
  profile: Profile;
}

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}

export function MobileNav({ profile }: MobileNavProps) {
  const showClinical = canAccessClinical(profile.role);
  const showAdmin = isAdminRole(profile.role);

  // Same order as desktop sidebar, capped at 5 items in bottom nav.
  // For owner/admin (who have 6 routes), "حسابي" is accessible from the top header.
  const bottomNavItems: NavItem[] = [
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
      : [{ to: '/me', label: 'حسابي', icon: 'user' as const }]),
  ];

  const gridColsClass =
    bottomNavItems.length === 5
      ? 'grid-cols-5'
      : bottomNavItems.length === 4
        ? 'grid-cols-4'
        : bottomNavItems.length === 3
          ? 'grid-cols-3'
          : 'grid-cols-2';

  return (
    <>
      <header className="no-print sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2.5 md:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <BrandLogo size="sm" />
          <span className="truncate text-sm font-bold text-ink">
            مركز الأهرام
          </span>
        </div>

        <NavLink
          to="/me"
          aria-label="حسابي"
          className={({ isActive }) =>
            `flex min-w-0 items-center gap-2 rounded-lg px-2 py-1 text-left transition-colors ${
              isActive ? 'bg-accent-soft text-accent' : 'hover:bg-paper'
            }`
          }
        >
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-ink">
              {profile.full_name}
            </p>
            <p className="truncate text-[11px] text-muted">
              {ROLE_LABELS[profile.role]}
            </p>
          </div>
          <Icon name="user" className="h-5 w-5 shrink-0 text-muted" />
        </NavLink>
      </header>

      <nav
        aria-label="التنقل السريع"
        className="no-print fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface md:hidden"
      >
        <ul className={`grid ${gridColsClass}`}>
          {bottomNavItems.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent ${
                    isActive
                      ? 'font-semibold text-accent'
                      : 'text-muted hover:text-ink'
                  }`
                }
              >
                <Icon name={item.icon} className="h-5 w-5" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
