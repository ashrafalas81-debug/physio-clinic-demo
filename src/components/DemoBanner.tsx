import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { DemoRole } from '../lib/demoStore';

const ROLE_OPTIONS: { role: DemoRole; label: string }[] = [
  { role: 'owner', label: 'المالك' },
  { role: 'reception', label: 'الاستقبال' },
  { role: 'therapist', label: 'أخصائي' },
];

export function DemoBanner() {
  const { demoRole, enterDemo, exitDemo } = useAuth();
  const navigate = useNavigate();

  if (!demoRole) return null;

  return (
    <div className="no-print border-b border-border bg-accent-soft px-4 py-2 text-xs text-ink">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-accent">وضع المعاينة التجريبي</span>
          <span className="text-muted">تبديل الدور:</span>
          <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
            {ROLE_OPTIONS.map((opt) => (
              <button
                key={opt.role}
                type="button"
                onClick={() => {
                  enterDemo(opt.role);
                  navigate('/', { replace: true });
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  demoRole === opt.role
                    ? 'bg-accent text-white'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            exitDemo();
            navigate('/login', { replace: true });
          }}
          className="font-semibold text-danger hover:underline"
        >
          خروج من المعاينة
        </button>
      </div>
    </div>
  );
}
