import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { CorrectPaymentAmountDialog } from '../components/CorrectPaymentAmountDialog';
import { EmptyState } from '../components/EmptyState';
import { ForbiddenView } from '../components/ForbiddenView';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PageHeader } from '../components/PageHeader';
import { VoidPaymentDialog } from '../components/VoidPaymentDialog';
import { useAuth } from '../context/AuthContext';
import {
  formatCairoDateTime,
  getCairoDayBoundsUtc,
} from '../lib/cairoTime';
import { mapClinicalErrorToArabic } from '../lib/errors';
import { formatEgp, PAYMENT_METHOD_LABELS } from '../lib/money';
import { isAdminRole } from '../lib/roles';
import { supabase } from '../lib/supabase';
import type {
  MoneySummary,
  Patient,
  PaymentRecord,
} from '../types/database';

export function MoneyPage() {
  const { profile } = useAuth();
  const tableCaptionId = useId();

  const [summary, setSummary] = useState<MoneySummary | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [patientFilter, setPatientFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [voidTarget, setVoidTarget] = useState<PaymentRecord | null>(null);
  const [correctTarget, setCorrectTarget] = useState<PaymentRecord | null>(null);

  const authorized = Boolean(profile && isAdminRole(profile.role));

  const patientMap = useMemo(() => {
    const map = new Map<string, Patient>();
    for (const p of patients) {
      map.set(p.id, p);
    }
    return map;
  }, [patients]);

  useEffect(() => {
    if (!authorized) return;

    void supabase
      .from('patients')
      .select('*')
      .order('full_name', { ascending: true })
      .then(({ data }) => {
        if (data) setPatients(data);
      });
  }, [authorized]);

  const loadMoneyData = useCallback(async (): Promise<void> => {
    setLoading(true);
    setErrorMessage(null);

    let paymentsQuery = supabase
      .from('payments')
      .select('*')
      .order('paid_at', { ascending: false });

    if (patientFilter) {
      paymentsQuery = paymentsQuery.eq('patient_id', patientFilter);
    }

    if (dateFrom) {
      const { startIso } = getCairoDayBoundsUtc(dateFrom);
      paymentsQuery = paymentsQuery.gte('paid_at', startIso);
    }

    if (dateTo) {
      const { endIso } = getCairoDayBoundsUtc(dateTo);
      paymentsQuery = paymentsQuery.lt('paid_at', endIso);
    }

    const [summaryRes, paymentsRes] = await Promise.all([
      supabase.rpc('get_money_summary'),
      paymentsQuery,
    ]);

    if (summaryRes.error || paymentsRes.error) {
      setErrorMessage(
        mapClinicalErrorToArabic(
          summaryRes.error ?? paymentsRes.error,
          'تعذّر تحميل البيانات المالية.',
        ),
      );
      setLoading(false);
      return;
    }

    setSummary(summaryRes.data?.[0] ?? null);
    setPayments(paymentsRes.data ?? []);
    setLoading(false);
  }, [dateFrom, dateTo, patientFilter]);

  useEffect(() => {
    if (!authorized) {
      setLoading(false);
      return;
    }
    void loadMoneyData();
  }, [authorized, loadMoneyData]);

  if (!profile) {
    return null;
  }

  // Non-admin users visiting /money receive a 403 screen and zero revenue figures
  if (!authorized) {
    return <ForbiddenView />;
  }

  return (
    <section aria-labelledby="money-heading" className="space-y-6">
      <PageHeader
        headingId="money-heading"
        title="الفلوس"
        subtitle="ملخص الإيرادات والمستحقات وسجل المدفوعات (توقيت القاهرة)"
      />

      {errorMessage && <AlertBanner variant="error" message={errorMessage} />}
      {successMessage && (
        <AlertBanner variant="success" message={successMessage} />
      )}

      {/* Summary Cards (computed in SQL via security definer get_money_summary) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium text-muted">إيرادات اليوم</p>
          <p className="mt-2 text-2xl font-bold text-ink" dir="ltr">
            {summary ? formatEgp(summary.today_revenue) : '0.00 ج.م'}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium text-muted">إيرادات هذا الشهر</p>
          <p className="mt-2 text-2xl font-bold text-ink" dir="ltr">
            {summary ? formatEgp(summary.month_revenue) : '0.00 ج.م'}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium text-muted">
            المستحقات والجلسات غير المدفوعة
          </p>
          <p className="mt-2 text-2xl font-bold text-ink" dir="ltr">
            {summary ? formatEgp(summary.outstanding_balance) : '0.00 ج.م'}
          </p>
          <p className="mt-1 text-xs text-muted">
            جلسات غير مدفوعة: {summary?.unpaid_sessions_count ?? 0}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="money-date-from"
            className="mb-1 block text-xs font-medium text-muted"
          >
            من تاريخ
          </label>
          <input
            id="money-date-from"
            type="date"
            dir="ltr"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-left text-xs text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div>
          <label
            htmlFor="money-date-to"
            className="mb-1 block text-xs font-medium text-muted"
          >
            إلى تاريخ
          </label>
          <input
            id="money-date-to"
            type="date"
            dir="ltr"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-left text-xs text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div>
          <label
            htmlFor="money-patient-filter"
            className="mb-1 block text-xs font-medium text-muted"
          >
            المريض
          </label>
          <select
            id="money-patient-filter"
            value={patientFilter}
            onChange={(e) => setPatientFilter(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <option value="">جميع المرضى</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Payments Table */}
      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : payments.length === 0 ? (
        <EmptyState message="لا توجد مدفوعات مطابقة للفلتر المحدد." />
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby={tableCaptionId}
          className="staff-table-wrapper rounded-xl md:border md:border-border md:bg-surface"
        >
          <table className="staff-table text-right text-sm">
            <caption id={tableCaptionId} className="sr-only">
              سجل المدفوعات
            </caption>
            <thead className="border-b border-border bg-paper text-xs font-semibold text-muted">
              <tr>
                <th scope="col" className="px-4 py-3.5 text-right font-semibold">
                  المريض
                </th>
                <th scope="col" className="px-4 py-3.5 text-right font-semibold">
                  المبلغ
                </th>
                <th scope="col" className="px-4 py-3.5 text-right font-semibold">
                  الطريقة
                </th>
                <th scope="col" className="px-4 py-3.5 text-right font-semibold">
                  التاريخ والوقت
                </th>
                <th scope="col" className="px-4 py-3.5 text-right font-semibold">
                  الحالة / ملاحظة
                </th>
                <th scope="col" className="px-4 py-3.5 text-right font-semibold">
                  الإجراء
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {payments.map((pay) => {
                const patient = patientMap.get(pay.patient_id);
                return (
                  <tr
                    key={pay.id}
                    className={pay.is_void ? 'bg-paper/70' : 'bg-surface'}
                  >
                    <th scope="row" className="px-4 py-3.5 text-right font-semibold text-ink">
                      <Link
                        to={`/patients/${pay.patient_id}`}
                        className="transition-colors hover:text-accent"
                      >
                        {patient?.full_name ?? 'ملف المريض'}
                      </Link>
                    </th>

                    <td data-label="المبلغ" className="px-4 py-3.5">
                      <span
                        dir="ltr"
                        className={`inline-block font-bold ${
                          pay.is_void ? 'text-muted line-through' : 'text-ink'
                        }`}
                      >
                        {formatEgp(pay.amount)}
                      </span>
                    </td>

                    <td data-label="الطريقة" className="px-4 py-3.5 text-muted">
                      {PAYMENT_METHOD_LABELS[pay.method]}
                    </td>

                    <td data-label="التاريخ والوقت" className="px-4 py-3.5 text-xs text-muted">
                      {formatCairoDateTime(pay.paid_at)}
                    </td>

                    <td data-label="الحالة" className="px-4 py-3.5 text-xs">
                      {pay.is_void ? (
                        <div className="space-y-0.5">
                          <span className="inline-flex rounded-md border border-danger-border bg-danger-soft px-2 py-0.5 font-semibold text-danger">
                            ملغاة
                          </span>
                          {pay.void_reason && (
                            <p className="text-danger">{pay.void_reason}</p>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted">{pay.note || 'سارية'}</span>
                      )}
                    </td>

                    <td data-label="الإجراء" className="px-4 py-3.5">
                      {!pay.is_void ? (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMessage(null);
                              setSuccessMessage(null);
                              setCorrectTarget(pay);
                            }}
                            className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-paper"
                          >
                            تعديل المبلغ
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMessage(null);
                              setSuccessMessage(null);
                              setVoidTarget(pay);
                            }}
                            className="inline-flex min-h-[36px] items-center justify-center rounded-lg px-3 py-1.5 text-xs font-semibold text-danger transition-colors hover:bg-danger-soft"
                          >
                            إلغاء الدفعة
                          </button>
                        </div>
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
      )}

      <VoidPaymentDialog
        payment={voidTarget}
        onClose={() => setVoidTarget(null)}
        onVoided={() => {
          setSuccessMessage('تم إلغاء الدفعة وتحديث الإجماليات.');
          void loadMoneyData();
        }}
      />

      <CorrectPaymentAmountDialog
        payment={correctTarget}
        onClose={() => setCorrectTarget(null)}
        onCorrected={() => {
          setSuccessMessage('تم تعديل مبلغ الدفعة وحفظه في سجل المراجعة.');
          void loadMoneyData();
        }}
      />
    </section>
  );
}
