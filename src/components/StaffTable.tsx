import { useId } from 'react';
import {
  canManageStaffRow,
  getAssignableRoles,
  ROLE_LABELS,
} from '../lib/roles';
import type { Profile, StaffRole } from '../types/database';
import { EmptyState } from './EmptyState';
import { RoleBadge } from './RoleBadge';
import { StatusBadge } from './StatusBadge';

interface StaffTableProps {
  staff: Profile[];
  callerId: string;
  callerRole: StaffRole;
  busyUserId: string | null;
  onChangeRole: (member: Profile, nextRole: StaffRole) => Promise<void>;
  onToggleActive: (member: Profile) => Promise<void>;
}

export function StaffTable({
  staff,
  callerId,
  callerRole,
  busyUserId,
  onChangeRole,
  onToggleActive,
}: StaffTableProps) {
  const captionId = useId();
  const assignableRoles = getAssignableRoles(callerRole);

  if (staff.length === 0) {
    return <EmptyState message="لا يوجد موظفون مسجّلون حالياً." />;
  }

  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
      className="staff-table-wrapper rounded-xl md:border md:border-border md:bg-surface"
    >
      <table className="staff-table text-right text-sm">
        <caption id={captionId} className="sr-only">
          قائمة فريق العمل في العيادة
        </caption>
        <thead className="border-b border-border bg-paper text-xs font-semibold text-muted">
          <tr>
            <th scope="col" className="px-4 py-3.5 text-right font-semibold">
              الاسم
            </th>
            <th scope="col" className="px-4 py-3.5 text-right font-semibold">
              الدور الوظيفي
            </th>
            <th scope="col" className="px-4 py-3.5 text-right font-semibold">
              رقم الهاتف
            </th>
            <th scope="col" className="px-4 py-3.5 text-right font-semibold">
              الحالة
            </th>
            <th scope="col" className="px-4 py-3.5 text-right font-semibold">
              الإجراءات
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {staff.map((member) => {
            const isSelf = member.id === callerId;
            const canManage = canManageStaffRow(callerRole, callerId, member);
            const isBusy = busyUserId === member.id;

            return (
              <tr
                key={member.id}
                className={member.is_active ? 'bg-surface' : 'bg-paper/60'}
              >
                <th scope="row" className="px-4 py-3.5 text-right font-semibold text-ink">
                  <div className="flex items-center gap-2">
                    <span>{member.full_name}</span>
                    {isSelf && (
                      <span className="rounded bg-paper px-1.5 py-0.5 text-[11px] font-medium text-muted border border-border">
                        أنت
                      </span>
                    )}
                  </div>
                </th>

                <td data-label="الدور الوظيفي" className="px-4 py-3.5">
                  {canManage ? (
                    <select
                      aria-label={`تغيير الدور الوظيفي لـ ${member.full_name}`}
                      value={member.role}
                      disabled={isBusy}
                      onChange={(e) =>
                        void onChangeRole(member, e.target.value as StaffRole)
                      }
                      className="min-h-[36px] rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-50"
                    >
                      {assignableRoles.map((roleOption) => (
                        <option key={roleOption} value={roleOption}>
                          {ROLE_LABELS[roleOption]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <RoleBadge role={member.role} />
                  )}
                </td>

                <td
                  data-label="رقم الهاتف"
                  className="px-4 py-3.5 text-muted"
                >
                  {member.phone ? (
                    <span dir="ltr" className="inline-block">
                      {member.phone}
                    </span>
                  ) : (
                    <span>—</span>
                  )}
                </td>

                <td data-label="الحالة" className="px-4 py-3.5">
                  <StatusBadge isActive={member.is_active} />
                </td>

                <td data-label="الإجراءات" className="px-4 py-3.5">
                  {canManage ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void onToggleActive(member)}
                      className={`inline-flex min-h-[36px] items-center justify-center rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50 ${
                        member.is_active
                          ? 'text-danger hover:bg-danger-soft'
                          : 'border border-border bg-surface text-ink hover:bg-paper'
                      }`}
                    >
                      {isBusy
                        ? 'جاري الحفظ...'
                        : member.is_active
                          ? 'إيقاف الحساب'
                          : 'إعادة التفعيل'}
                    </button>
                  ) : (
                    <span className="text-xs text-muted">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
