import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatCairoDateTime } from '../lib/cairoTime';
import { mapClinicalErrorToArabic } from '../lib/errors';
import { formatEgp, PAYMENT_METHOD_LABELS } from '../lib/money';
import {
  canManagePatientsAndAppointments,
  isAdminRole,
} from '../lib/roles';
import { supabase } from '../lib/supabase';
import type {
  PackageRecord,
  PackageUsage,
  PatientPaidTotal,
  PatientSessionBalance,
  PaymentRecord,
  StaffRole,
} from '../types/database';
import { AddPackageDialog } from './AddPackageDialog';
import { CorrectPaymentAmountDialog } from './CorrectPaymentAmountDialog';
import { Icon } from './Icon';
import {
  formatRemainingSessionsArabic,
  PackageBalanceBadge,
} from './PackageBalanceBadge';
import { RecordPaymentDialog } from './RecordPaymentDialog';
import { StatusBadge } from './StatusBadge';
import { VoidPaymentDialog } from './VoidPaymentDialog';

interface PatientMoneyTabProps {
  patientId: string;
  callerId: string;
  callerRole: StaffRole;
  onBalanceChanged?: () => void;
}

export function PatientMoneyTab({
  patientId,
  callerId,
  callerRole,
  onBalanceChanged,
}: PatientMoneyTabProps) {
  const [packages, setPackages] = useState<PackageRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [balance, setBalance] = useState<PatientSessionBalance | undefined>(
    undefined,
  );
  const [usageList, setUsageList] = useState<PackageUsage[]>([]);
  const [paidSummary, setPaidSummary] = useState<PatientPaidTotal | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyPackageId, setBusyPackageId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isAddPkgOpen, setIsAddPkgOpen] = useState(false);
  const [isAddPayOpen, setIsAddPayOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<PaymentRecord | null>(null);
  const [correctTarget, setCorrectTarget] = useState<PaymentRecord | null>(null);

  const canManage = canManagePatientsAndAppointments(callerRole);
  const canVoid = isAdminRole(callerRole);

  const usageByPackage = useMemo(() => {
    const map = new Map<string, PackageUsage>();
    for (const u of usageList) {
      map.set(u.package_id, u);
    }
    return map;
  }, [usageList]);

  const packageTitles = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of packages) {
      map.set(p.id, p.title);
    }
    return map;
  }, [packages]);

  const loadData = useCallback(async (): Promise<void> => {
    setLoading(true);
    setErrorMessage(null);

    const [pkgRes, payRes, balRes, usageRes, paidRes] = await Promise.all([
      supabase
        .from('packages')
        .select('*')
        .eq('patient_id', patientId)
        .order('created_at', { ascending: false }),
      supabase
        .from('payments')
        .select('*')
        .eq('patient_id', patientId)
        .order('paid_at', { ascending: false }),
      supabase.rpc('get_patient_session_balances', {
        p_patient_ids: [patientId],
      }),
      supabase.rpc('get_patient_package_usage', {
        p_patient_id: patientId,
      }),
      canManage
        ? supabase.rpc('get_patient_paid_total', {
            p_patient_id: patientId,
          })
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (pkgRes.error || payRes.error) {
      setErrorMessage(
        mapClinicalErrorToArabic(
          pkgRes.error ?? payRes.error,
          'تعذّر تحميل بيانات الباقات والمدفوعات.',
        ),
      );
      setLoading(false);
      return;
    }

    setPackages(pkgRes.data ?? []);
    setPayments(payRes.data ?? []);
    setBalance(balRes.data?.[0]);
    setUsageList(usageRes.data ?? []);
    setPaidSummary(paidRes.data?.[0] ?? null);
    setLoading(false);
  }, [patientId, canManage]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleTogglePackageActive(pkg: PackageRecord): Promise<void> {
    setBusyPackageId(pkg.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { error } = await supabase
      .from('packages')
      .update({ is_active: !pkg.is_active })
      .eq('id', pkg.id);

    setBusyPackageId(null);

    if (error) {
      setErrorMessage(
        mapClinicalErrorToArabic(error, 'تعذّر تحديث حالة الباقة.'),
      );
      return;
    }

    setSuccessMessage(
      pkg.is_active
        ? 'تم إيقاف الباقة عن الخصم التلقائي مع الاحتفاظ برصيدها المتبقي.'
        : 'تمت إعادة تفعيل الباقة بنجاح.',
    );
    await loadData();
    onBalanceChanged?.();
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">جاري تحميل الباقات والمدفوعات...</p>
      </div>
    );
  }

  return (
    <div role="tabpanel" className="space-y-6">
      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-danger-border bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="rounded-lg border border-accent/25 bg-accent-soft px-4 py-3 text-sm text-accent"
        >
          {successMessage}
        </div>
      )}

      {/* Summary Cards */}
      <div
        className={`grid grid-cols-1 gap-4 ${
          canManage ? 'sm:grid-cols-3' : 'sm:grid-cols-1'
        }`}
      >
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium text-muted">رصيد الجلسات المتبقي</p>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <p className="text-2xl font-bold text-ink">
              {balance
                ? formatRemainingSessionsArabic(balance.remaining_sessions)
                : '0 جلسات'}
            </p>
            <PackageBalanceBadge balance={balance} />
          </div>
          {balance && balance.total_sessions > 0 && (
            <p className="mt-1.5 text-xs text-muted">
              مستخدم {balance.used_sessions} من أصل {balance.total_sessions} جلسة
              في الباقات النشطة
            </p>
          )}
        </div>

        {canManage && paidSummary && (
          <>
            <div className="rounded-xl border border-border bg-surface p-5">
              <p className="text-xs font-medium text-muted">إجمالي المدفوعات</p>
              <p className="mt-2 text-2xl font-bold text-accent" dir="ltr">
                {formatEgp(paidSummary.paid_total)}
              </p>
              <p className="mt-1.5 text-xs text-muted">
                المدفوعات السارية غير الملغاة
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-5">
              <p className="text-xs font-medium text-muted">جلسات غير مدفوعة</p>
              <p className="mt-2 text-2xl font-bold text-ink">
                {paidSummary.unpaid_sessions_count}
              </p>
              <p className="mt-1.5 text-xs text-muted">
                إجمالي قيمة الباقات: {formatEgp(paidSummary.packages_total)}
              </p>
            </div>
          </>
        )}
      </div>

      {/* Packages Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-ink">الباقات</h2>
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                setSuccessMessage(null);
                setIsAddPkgOpen(true);
              }}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-hover"
            >
              <Icon name="plus" className="h-4 w-4" />
              <span>إضافة باقة</span>
            </button>
          )}
        </div>

        {packages.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center">
            <p className="text-sm text-muted">لا توجد باقات مسجّلة لهذا المريض.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {packages.map((pkg) => {
              const usage = usageByPackage.get(pkg.id);
              const used = usage?.used_sessions ?? 0;
              const remaining = usage?.remaining_sessions ?? pkg.total_sessions;

              return (
                <div
                  key={pkg.id}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-ink">{pkg.title}</p>
                      <StatusBadge isActive={pkg.is_active} />
                      {pkg.is_active && remaining === 0 && (
                        <span className="rounded-md border border-danger-border bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">
                          باقة مخلّصة
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted">
                      الجلسات: {used} مستخدمة / {pkg.total_sessions} إجمالي — المتبقي:{' '}
                      <strong className="text-ink">{remaining}</strong>
                    </p>
                    <p className="text-xs text-muted">
                      تاريخ البدء:{' '}
                      <span dir="ltr" className="inline-block">
                        {pkg.started_at}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-sm font-bold text-ink" dir="ltr">
                      {formatEgp(pkg.price)}
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        disabled={busyPackageId === pkg.id}
                        onClick={() => void handleTogglePackageActive(pkg)}
                        className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-paper disabled:opacity-50"
                      >
                        {pkg.is_active ? 'إيقاف التفعيل' : 'تفعيل'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Payments Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-ink">المدفوعات</h2>
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                setSuccessMessage(null);
                setIsAddPayOpen(true);
              }}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-accent bg-surface px-3.5 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent-soft"
            >
              <Icon name="plus" className="h-4 w-4" />
              <span>تسجيل دفعة</span>
            </button>
          )}
        </div>

        {payments.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center">
            <p className="text-sm text-muted">لا توجد مدفوعات مسجّلة لهذا المريض.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {payments.map((pay) => (
              <div
                key={pay.id}
                className={`flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center sm:justify-between ${
                  pay.is_void ? 'bg-paper/70' : 'bg-surface'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      dir="ltr"
                      className={`text-sm font-bold ${
                        pay.is_void ? 'text-muted line-through' : 'text-ink'
                      }`}
                    >
                      {formatEgp(pay.amount)}
                    </span>
                    <span className="rounded-md border border-border bg-paper px-2 py-0.5 text-xs text-muted">
                      {PAYMENT_METHOD_LABELS[pay.method]}
                    </span>
                    {pay.is_void && (
                      <span className="rounded-md border border-danger-border bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">
                        ملغاة
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-muted">
                    {formatCairoDateTime(pay.paid_at)}
                    {pay.package_id && packageTitles.get(pay.package_id)
                      ? ` — ${packageTitles.get(pay.package_id)}`
                      : ''}
                  </p>

                  {pay.note && <p className="text-xs text-ink/80">{pay.note}</p>}

                  {pay.is_void && pay.void_reason && (
                    <p className="text-xs text-danger">
                      سبب الإلغاء: {pay.void_reason}
                    </p>
                  )}
                </div>

                {canVoid && !pay.is_void && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMessage(null);
                        setSuccessMessage(null);
                        setCorrectTarget(pay);
                      }}
                      className="inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-paper"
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
                      className="inline-flex min-h-[36px] shrink-0 items-center justify-center rounded-lg px-3 py-1.5 text-xs font-semibold text-danger transition-colors hover:bg-danger-soft"
                    >
                      إلغاء الدفعة
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {canManage && (
        <>
          <AddPackageDialog
            open={isAddPkgOpen}
            patientId={patientId}
            createdBy={callerId}
            onClose={() => setIsAddPkgOpen(false)}
            onCreated={() => {
              setSuccessMessage('تمت إضافة الباقة بنجاح.');
              void loadData();
              onBalanceChanged?.();
            }}
          />

          <RecordPaymentDialog
            open={isAddPayOpen}
            patientId={patientId}
            createdBy={callerId}
            packages={packages}
            onClose={() => setIsAddPayOpen(false)}
            onRecorded={() => {
              setSuccessMessage('تم تسجيل الدفعة بنجاح.');
              void loadData();
            }}
          />
        </>
      )}

      {canVoid && (
        <>
          <VoidPaymentDialog
            payment={voidTarget}
            onClose={() => setVoidTarget(null)}
            onVoided={() => {
              setSuccessMessage('تم إلغاء الدفعة وتحديث الإجماليات.');
              void loadData();
            }}
          />
          <CorrectPaymentAmountDialog
            payment={correctTarget}
            onClose={() => setCorrectTarget(null)}
            onCorrected={() => {
              setSuccessMessage('تم تعديل مبلغ الدفعة وحفظه في سجل المراجعة.');
              void loadData();
            }}
          />
        </>
      )}
    </div>
  );
}
