import {
  formatCairoDateTime,
  formatCairoLongDate,
  getCairoTodayDateString,
} from '../lib/cairoTime';
import { calculateAgeLabel, DEPARTMENT_LABELS } from '../lib/clinical';
import { formatEgp } from '../lib/money';
import type { NumericValue, SharedReportData } from '../types/database';
import { BrandLogo } from './BrandLogo';

interface PatientReportDocumentProps {
  report: SharedReportData;
  /** Shown ONLY when caller is owner or admin on the internal printable report. Never set on /r/:token. */
  adminPaidTotal?: NumericValue | null;
}

export function PatientReportDocument({
  report,
  adminPaidTotal = null,
}: PatientReportDocumentProps) {
  const printDateLabel = formatCairoLongDate(getCairoTodayDateString());

  return (
    <article className="print-sheet mx-auto max-w-[210mm] rounded-xl border border-border bg-surface p-6 text-ink sm:p-10">
      {/* Clinic Logo at top right (start in RTL) with full centre name beside it */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-accent pb-5">
        <div className="flex items-center gap-4">
          <BrandLogo size="md" />
          <div>
            <h1 className="text-lg font-bold text-ink sm:text-xl">
              مركز الأهرام للعلاج الطبيعي والتأهيل
            </h1>
            <p className="text-xs font-medium text-muted" dir="ltr">
              Al-Ahram Physiotherapy &amp; Rehabilitation
            </p>
          </div>
        </div>
        <div className="text-left text-xs text-muted">
          <p>تاريخ التقرير</p>
          <p className="mt-0.5 font-semibold text-ink">{printDateLabel}</p>
        </div>
      </header>

      {/* Patient Summary Grid */}
      <section className="mt-6">
        <h2 className="mb-3 text-sm font-bold text-ink">بيانات المريض</h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-lg border border-border bg-paper p-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted">اسم المريض</dt>
            <dd className="mt-0.5 font-semibold text-ink">{report.patient_name}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">العمر</dt>
            <dd className="mt-0.5 font-medium text-ink">
              {calculateAgeLabel(report.date_of_birth)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">رقم الهاتف</dt>
            <dd className="mt-0.5 font-medium text-ink" dir="ltr">
              {report.phone || '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">القسم</dt>
            <dd className="mt-0.5 font-medium text-ink">
              {report.department ? DEPARTMENT_LABELS[report.department] : '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">الطبيب المحوّل</dt>
            <dd className="mt-0.5 font-medium text-ink">
              {report.referring_doctor || '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">الأخصائي المعالج</dt>
            <dd className="mt-0.5 font-medium text-ink">
              {report.therapist_name || '—'}
            </dd>
          </div>
        </dl>
      </section>

      {/* Clinical Notes */}
      {report.notes && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-bold text-ink">
            ملاحظات الحالة والخطة العلاجية
          </h2>
          <p className="whitespace-pre-wrap rounded-lg border border-border bg-surface p-4 text-sm leading-relaxed text-ink">
            {report.notes}
          </p>
        </section>
      )}

      {/* Sessions Table */}
      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-ink">سجل الجلسات المكتملة</h2>
          <span className="rounded-md border border-border bg-paper px-2.5 py-0.5 text-xs font-semibold text-ink">
            إجمالي الجلسات: {report.session_count}
          </span>
        </div>

        {report.sessions.length === 0 ? (
          <p className="rounded-lg border border-border bg-paper p-4 text-center text-sm text-muted">
            لا توجد جلسات مكتملة مسجّلة حتى الآن.
          </p>
        ) : (
          <table className="w-full border-collapse text-right text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-border bg-paper text-muted">
                <th className="px-3 py-2 text-right font-semibold">رقم الجلسة</th>
                <th className="px-3 py-2 text-right font-semibold">التاريخ والوقت</th>
                <th className="px-3 py-2 text-right font-semibold">الأخصائي</th>
                <th className="px-3 py-2 text-right font-semibold">ملاحظات الجلسة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {report.sessions.map((s) => (
                <tr key={s.session_no}>
                  <td className="px-3 py-2 font-semibold text-ink">
                    جلسة {s.session_no}
                  </td>
                  <td className="px-3 py-2 text-muted">
                    {formatCairoDateTime(s.done_at)}
                  </td>
                  <td className="px-3 py-2 text-muted">
                    {s.therapist_name || report.therapist_name || '—'}
                  </td>
                  <td className="px-3 py-2 text-ink">{s.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Owner/Admin-only financial line (never shown to therapists/reception or on public /r/:token) */}
      {adminPaidTotal !== null && adminPaidTotal !== undefined && (
        <section className="mt-6 rounded-lg border border-border bg-paper p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-ink">إجمالي المدفوعات المسجّلة</span>
            <span dir="ltr" className="font-bold text-ink">
              {formatEgp(adminPaidTotal)}
            </span>
          </div>
        </section>
      )}

      {/* Report Footer */}
      <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-xs text-muted">
        <span>مركز الأهرام للعلاج الطبيعي والتأهيل</span>
        <span>تاريخ الطباعة: {printDateLabel}</span>
      </footer>
    </article>
  );
}
