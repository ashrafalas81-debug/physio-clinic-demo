import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { PatientReportDocument } from '../components/PatientReportDocument';
import { supabase } from '../lib/supabase';
import type { SharedReportData } from '../types/database';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function SharedReportPage() {
  const { token } = useParams<{ token: string }>();

  const [report, setReport] = useState<SharedReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [invalidOrExpired, setInvalidOrExpired] = useState(false);

  useEffect(() => {
    if (!token || !UUID_REGEX.test(token)) {
      setInvalidOrExpired(true);
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function fetchShared(): Promise<void> {
      setLoading(true);
      setInvalidOrExpired(false);

      const { data, error } = await supabase.rpc('get_shared_report', {
        p_token: token ?? '',
      });

      if (cancelled) return;

      if (error || !data) {
        setInvalidOrExpired(true);
        setLoading(false);
        return;
      }

      setReport(data);
      setLoading(false);
    }

    void fetchShared();

    return () => {
      cancelled = true;
    };
  }, [token]);

  if (loading) {
    return (
      <div
        className="flex min-h-screen items-center justify-center bg-paper px-4"
        role="status"
      >
        <p className="text-sm text-muted">جاري تحميل التقرير...</p>
      </div>
    );
  }

  if (invalidOrExpired || !report) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-4 py-12">
        <div className="w-full max-w-md rounded-xl border border-border bg-surface p-8 text-center">
          <h1 className="text-xl font-bold text-ink">
            رابط التقرير غير متاح
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-muted">
            هذا الرابط غير صالح أو انتهت صلاحيته. يرجى التواصل مع مركز الأهرام
            للعلاج الطبيعي والتأهيل للحصول على رابط جديد.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper px-4 py-6 sm:px-6 sm:py-8">
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-3">
        <p className="text-xs text-muted">
          نسخة للعرض والطباعة فقط — مركز الأهرام للعلاج الطبيعي والتأهيل
        </p>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-accent px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hover"
        >
          طباعة / حفظ PDF
        </button>
      </div>

      <PatientReportDocument report={report} adminPaidTotal={null} />
    </div>
  );
}
