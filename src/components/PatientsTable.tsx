import { useId } from 'react';
import { Link } from 'react-router-dom';
import { DEPARTMENT_LABELS } from '../lib/clinical';
import type { Patient } from '../types/database';
import { EmptyState } from './EmptyState';
import { PhoneLink } from './PhoneLink';
import { StatusBadge } from './StatusBadge';

interface PatientsTableProps {
  patients: Patient[];
  hasSearchQuery: boolean;
}

export function PatientsTable({ patients, hasSearchQuery }: PatientsTableProps) {
  const captionId = useId();

  if (patients.length === 0) {
    return (
      <EmptyState
        message={
          hasSearchQuery
            ? 'لا توجد نتائج مطابقة للبحث.'
            : 'لا يوجد مرضى مسجّلون حالياً.'
        }
      />
    );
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
          قائمة المرضى
        </caption>
        <thead className="border-b border-border bg-paper text-xs font-semibold text-muted">
          <tr>
            <th scope="col" className="px-4 py-3.5 text-right font-semibold">
              الاسم
            </th>
            <th scope="col" className="px-4 py-3.5 text-right font-semibold">
              رقم الهاتف
            </th>
            <th scope="col" className="px-4 py-3.5 text-right font-semibold">
              القسم
            </th>
            <th scope="col" className="px-4 py-3.5 text-right font-semibold">
              الحالة
            </th>
            <th scope="col" className="px-4 py-3.5 text-right font-semibold">
              الملف
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {patients.map((patient) => (
            <tr
              key={patient.id}
              className={patient.is_active ? 'bg-surface' : 'bg-paper/60'}
            >
              <th scope="row" className="px-4 py-3.5 text-right font-semibold text-ink">
                <Link
                  to={`/patients/${patient.id}`}
                  className="transition-colors hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                >
                  {patient.full_name}
                </Link>
              </th>

              <td data-label="رقم الهاتف" className="px-4 py-3.5">
                <PhoneLink phone={patient.phone} />
              </td>

              <td data-label="القسم" className="px-4 py-3.5 text-muted">
                {patient.department ? DEPARTMENT_LABELS[patient.department] : '—'}
              </td>

              <td data-label="الحالة" className="px-4 py-3.5">
                <StatusBadge isActive={patient.is_active} />
              </td>

              <td data-label="الملف" className="px-4 py-3.5">
                <Link
                  to={`/patients/${patient.id}`}
                  className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                >
                  فتح الملف
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
