import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ForbiddenView } from '../components/ForbiddenView';
import { PatientReportDocument } from '../components/PatientReportDocument';
import { WhatsAppButton } from '../components/WhatsAppButton';
import { useAuth } from '../context/AuthContext';
import { mapClinicalErrorToArabic } from '../lib/errors';
import { buildReportShareMessage } from '../lib/phone';
import { canAccessClinical, isAdminRole } from '../lib/roles';
import { supabase } from '../lib/supabase';
import type {
  NumericValue,
  ReportLinkRecord,
  SharedReportData,
} from '../types/database';

export function PatientReportPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();

  const [report, setReport] = useState<SharedReportData | null>(null);
  const [adminPaidTotal, setAdminPaidTotal] = useState<NumericValue | null>(null);
  const [activeLink, setActiveLink] = useState<ReportLinkRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [creatingLink, setCreatingLink] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedMessage, setCopiedMessage] = useState<string | null>(null);

  const authorized = Boolean(profile && canAccessClinical(profile.role));
  const showRevenue = Boolean(profile && isAdminRole(profile.role));

  const loadReport = useCallback(async (): Promise<void> => {
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setNotFound(false);
    setErrorMessage(null);

    const [patientRes, sessionsRes, apptsRes, therapistsRes, linkRes, paidRes] =
      await Promise.all([
        supabase.from('patients').select('*').eq('id', id).maybeSingle(),
        supabase
          .from('sessions')
          .select('*')
          .eq('patient_id', id)
          .order('session_no', { ascending: true }),
        supabase
          .from('appointments')
          .select('therapist_id, starts_at')
          .eq('patient_id', id)
          .order('starts_at', { ascending: false })
          .limit(1),
        supabase.rpc('list_therapists'),
        supabase
          .from('report_links')
          .select('*')
          .eq('patient_id', id)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        showRevenue
          ? supabase.rpc('get_patient_paid_total', { p_patient_id: id })
          : Promise.resolve({ data: null, error: null }),
      ]);

    if (patientRes.error) {
      setErrorMessage(
        mapClinicalErrorToArabic(patientRes.error, 'تعذّر تحميل بيانات التقرير.'),
      );
      setLoading(false);
      return;
    }

    if (!patientRes.data) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    const therapistNameMap = new Map<string, string>();
    for (const t of therapistsRes.data ?? []) {
      therapistNameMap.set(t.id, t.full_name);
    }

    const loadedSessions = sessionsRes.data ?? [];
    const latestSession = loadedSessions[loadedSessions.length - 1];
    const latestAppt = apptsRes.data?.[0];
    const primaryTherapistId =
      latestSession?.therapist_id ?? latestAppt?.therapist_id ?? null;

    setReport({
      patient_name: patientRes.data.full_name,
      date_of_birth: patientRes.data.date_of_birth,
      phone: patientRes.data.phone,
      department: patientRes.data.department,
      referring_doctor: patientRes.data.referring_doctor,
      notes: patientRes.data.notes,
      therapist_name: primaryTherapistId
        ? (therapistNameMap.get(primaryTherapistId) ?? null)
        : null,
      session_count: loadedSessions.length,
      sessions: loadedSessions.map((s) => ({
        session_no: s.session_no,
        done_at: s.done_at,
        notes: s.notes,
        therapist_name: therapistNameMap.get(s.therapist_id) ?? null,
      })),
    });

    setActiveLink(linkRes.data ?? null);
    setAdminPaidTotal(
      showRevenue ? (paidRes.data?.[0]?.paid_total ?? null) : null,
    );
    setLoading(false);
  }, [id, showRevenue]);

  useEffect(() => {
    if (!authorized) {
      setLoading(false);
      return;
    }
    void loadReport();
  }, [authorized, loadReport]);

  if (!profile) return null;
  if (!authorized) return <ForbiddenView />;

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">جاري تجهيز التقرير...</p>
      </div>
    );
  }

  if (notFound || !report || !id) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-border bg-surface p-8 text-center">
        <h1 className="text-lg font-bold text-ink">التقرير غير متاح</h1>
        <p className="mt-2 text-sm text-muted">
          لم يتم العثور على المريض أو لا تملك صلاحية عرض تقريره.
        </p>
        <Link
          to="/patients"
          className="mt-5 inline-flex min-h-[42px] items-center justify-center rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white"
        >
          العودة إلى المرضى
        </Link>
      </div>
    );
  }

  const basePath = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;

  const shareUrl = activeLink
    ? `${window.location.origin}${basePath}r/${activeLink.token}`
    : null;

  async function handleCreateShareLink(): Promise<void> {
    if (!id || !profile) return;

    setCreatingLink(true);
    setErrorMessage(null);
    setCopiedMessage(null);

    const { data, error } = await supabase
      .from('report_links')
      .insert({
        patient_id: id,
        created_by: profile.id,
      })
      .select('*')
      .single();

    setCreatingLink(false);

    if (error || !data) {
      setErrorMessage(
        mapClinicalErrorToArabic(error, 'تعذّر إنشاء رابط مشاركة التقرير.'),
      );
      return;
    }

    setActiveLink(data);
    setCopiedMessage('تم إنشاء رابط مشاركة صالح لمدة 14 يوماً.');
  }

  async function handleCopyShareUrl(): Promise<void> {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedMessage('تم نسخ رابط التقرير.');
    } catch {
      setCopiedMessage('يمكنك نسخ الرابط الظاهر أدناه.');
    }
  }

  return (
    <div className="space-y-5">
      {/* Non-printable action bar */}
      <div className="no-print space-y-3 rounded-xl border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to={`/patients/${id}`}
            className="text-sm font-medium text-muted transition-colors hover:text-accent"
          >
            العودة إلى ملف المريض
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-hover"
            >
              طباعة
            </button>

            <button
              type="button"
              disabled={creatingLink}
              onClick={() => void handleCreateShareLink()}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-paper disabled:opacity-50"
            >
              {creatingLink
                ? 'جاري إنشاء الرابط...'
                : shareUrl
                  ? 'تجديد رابط المشاركة'
                  : 'إنشاء رابط مشاركة (14 يوماً)'}
            </button>

            {shareUrl && (
              <WhatsAppButton
                phone={report.phone}
                message={buildReportShareMessage(report.patient_name, shareUrl)}
                label="إرسال التقرير عبر واتساب"
                onError={(msg) => setErrorMessage(msg)}
              />
            )}
          </div>
        </div>

        <p className="text-xs text-muted">
          للحصول على نسخة PDF من التقرير، اضغط «طباعة» ثم اختر «حفظ بتنسيق PDF / Save as PDF» من نافذة الطباعة في المتصفح.
        </p>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-danger-border bg-danger-soft px-3.5 py-2 text-xs text-danger"
          >
            {errorMessage}
          </div>
        )}

        {copiedMessage && (
          <div
            role="status"
            className="rounded-lg border border-accent/25 bg-accent-soft px-3.5 py-2 text-xs text-accent"
          >
            {copiedMessage}
          </div>
        )}

        {shareUrl && (
          <div className="flex flex-col gap-2 rounded-lg border border-border bg-paper p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-muted">
                رابط المشاركة العام (صالح لمدة 14 يوماً بدون تسجيل دخول):
              </p>
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                dir="ltr"
                className="mt-0.5 block truncate text-left text-xs font-medium text-accent underline"
              >
                {shareUrl}
              </a>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyShareUrl()}
              className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-lg border border-border bg-surface px-3 py-1 text-xs font-medium text-ink hover:bg-paper"
            >
              نسخ الرابط
            </button>
          </div>
        )}
      </div>

      <PatientReportDocument
        report={report}
        adminPaidTotal={showRevenue ? adminPaidTotal : null}
      />
    </div>
  );
}
