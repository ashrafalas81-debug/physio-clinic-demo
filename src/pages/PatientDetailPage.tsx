import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppointmentStatusBadge } from '../components/AppointmentStatusBadge';
import { ForbiddenView } from '../components/ForbiddenView';
import { PackageBalanceBadge } from '../components/PackageBalanceBadge';
import { PatientFilesTab } from '../components/PatientFilesTab';
import { PatientMoneyTab } from '../components/PatientMoneyTab';
import { PhoneLink } from '../components/PhoneLink';
import { StatusBadge } from '../components/StatusBadge';
import { UndoCompletionDialog } from '../components/UndoCompletionDialog';
import { WhatsAppButton } from '../components/WhatsAppButton';
import { useAuth } from '../context/AuthContext';
import { getAppointmentCompletionFeedback } from '../lib/appointmentCompletion';
import { formatCairoDateTime, formatCairoTimeRange } from '../lib/cairoTime';
import {
  APPOINTMENT_STATUS_LABELS,
  calculateAgeLabel,
  DEPARTMENT_LABELS,
  GENDER_LABELS,
} from '../lib/clinical';
import { mapClinicalErrorToArabic } from '../lib/errors';
import {
  buildAppointmentReminderMessage,
  buildPatientGreetingMessage,
  buildReportShareMessage,
} from '../lib/phone';
import {
  canAccessClinical,
  canManagePatientsAndAppointments,
  isAdminRole,
} from '../lib/roles';
import { supabase } from '../lib/supabase';
import {
  ALL_APPOINTMENT_STATUSES,
  ALL_DEPARTMENTS,
  ALL_GENDERS,
  type Appointment,
  type AppointmentStatus,
  type Department,
  type Gender,
  type Patient,
  type PatientSessionBalance,
  type PatientSessionDetail,
  type ReportLinkRecord,
  type TherapistSummary,
} from '../types/database';

type DetailTab = 'details' | 'appointments' | 'sessions' | 'money' | 'files';

export function PatientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();

  const [patient, setPatient] = useState<Patient | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [sessions, setSessions] = useState<PatientSessionDetail[]>([]);
  const [therapists, setTherapists] = useState<TherapistSummary[]>([]);
  const [balance, setBalance] = useState<PatientSessionBalance | undefined>(
    undefined,
  );
  const [activeReportLink, setActiveReportLink] =
    useState<ReportLinkRecord | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('details');
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [savingDetails, setSavingDetails] = useState(false);
  const [busyAppointmentId, setBusyAppointmentId] = useState<string | null>(null);
  const [undoTarget, setUndoTarget] = useState<Appointment | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [sessionNoteDraft, setSessionNoteDraft] = useState('');
  const [savingSessionNote, setSavingSessionNote] = useState(false);

  // Editable detail fields (for owner, admin, reception)
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [department, setDepartment] = useState<Department | ''>('');
  const [referringDoctor, setReferringDoctor] = useState('');
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);

  const authorized = Boolean(profile && canAccessClinical(profile.role));
  const canEdit = Boolean(
    profile && canManagePatientsAndAppointments(profile.role),
  );
  const canSeeMoneyTab = Boolean(profile && isAdminRole(profile.role));

  const therapistNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of therapists) {
      map.set(t.id, t.full_name);
    }
    return map;
  }, [therapists]);

  const loadPatientData = useCallback(async (): Promise<void> => {
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setNotFound(false);
    setErrorMessage(null);

    const [patientRes, apptRes, sessionRes, therapistRes, balanceRes, linkRes] =
      await Promise.all([
        supabase.from('patients').select('*').eq('id', id).maybeSingle(),
        supabase
          .from('appointments')
          .select('*')
          .eq('patient_id', id)
          .order('starts_at', { ascending: false }),
        supabase.rpc('list_patient_sessions', { p_patient_id: id }),
        supabase.rpc('list_therapists'),
        supabase.rpc('get_patient_session_balances', {
          p_patient_ids: [id],
        }),
        supabase
          .from('report_links')
          .select('*')
          .eq('patient_id', id)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

    if (patientRes.error) {
      setErrorMessage(
        mapClinicalErrorToArabic(patientRes.error, 'تعذّر تحميل بيانات المريض.'),
      );
      setLoading(false);
      return;
    }

    if (!patientRes.data) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    const loaded = patientRes.data;
    setPatient(loaded);
    setFullName(loaded.full_name);
    setPhone(loaded.phone ?? '');
    setDateOfBirth(loaded.date_of_birth ?? '');
    setGender(loaded.gender ?? '');
    setDepartment(loaded.department ?? '');
    setReferringDoctor(loaded.referring_doctor ?? '');
    setNotes(loaded.notes ?? '');
    setIsActive(loaded.is_active);

    setAppointments(apptRes.data ?? []);
    setSessions(sessionRes.data ?? []);
    setTherapists(therapistRes.data ?? []);
    setBalance(balanceRes.data?.[0]);
    setActiveReportLink(linkRes.data ?? null);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    if (!authorized) {
      setLoading(false);
      return;
    }
    void loadPatientData();
  }, [authorized, loadPatientData]);

  if (!profile) {
    return null;
  }

  if (!authorized) {
    return <ForbiddenView />;
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-surface p-8 text-center">
        <p className="text-sm text-muted">جاري تحميل ملف المريض...</p>
      </div>
    );
  }

  if (notFound || !patient) {
    return (
      <section className="mx-auto max-w-lg py-10">
        <div className="rounded-xl border border-border bg-surface p-8 text-center">
          <h1 className="text-xl font-bold text-ink">ملف المريض غير متاح</h1>
          <p className="mt-2 text-sm text-muted">
            لم يتم العثور على هذا المريض أو لا تملك صلاحية عرض ملفه.
          </p>
          <Link
            to="/patients"
            className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover"
          >
            العودة إلى قائمة المرضى
          </Link>
        </div>
      </section>
    );
  }

  async function handleSaveDetails(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!patient || !canEdit) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setErrorMessage('يرجى إدخال الاسم الكامل للمريض.');
      return;
    }

    setSavingDetails(true);
    try {
      const { data, error } = await supabase
        .from('patients')
        .update({
          full_name: trimmedName,
          phone: phone.trim().length > 0 ? phone.trim() : null,
          date_of_birth: dateOfBirth || null,
          gender: gender || null,
          department: department || null,
          referring_doctor:
            referringDoctor.trim().length > 0 ? referringDoctor.trim() : null,
          notes: notes.trim().length > 0 ? notes.trim() : null,
          is_active: isActive,
        })
        .eq('id', patient.id)
        .select('*')
        .single();

      if (error || !data) {
        setErrorMessage(
          mapClinicalErrorToArabic(error, 'تعذّر حفظ بيانات المريض.'),
        );
        return;
      }

      setPatient(data);
      setSuccessMessage('تم حفظ بيانات المريض بنجاح.');
    } finally {
      setSavingDetails(false);
    }
  }

  async function handleAppointmentStatusChange(
    appointment: Appointment,
    nextStatus: AppointmentStatus,
  ): Promise<void> {
    if (appointment.status === nextStatus) return;

    setBusyAppointmentId(appointment.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { data, error } = await supabase
      .from('appointments')
      .update({ status: nextStatus })
      .eq('id', appointment.id)
      .select('*')
      .single();

    setBusyAppointmentId(null);

    if (error || !data) {
      setErrorMessage(
        mapClinicalErrorToArabic(error, 'تعذّر تحديث حالة الموعد.'),
      );
      return;
    }

    setAppointments((prev) =>
      prev.map((row) => (row.id === data.id ? data : row)),
    );

    if (nextStatus === 'completed') {
      const [sessionsRes, feedback, balanceRes] = await Promise.all([
        supabase.rpc('list_patient_sessions', {
          p_patient_id: appointment.patient_id,
        }),
        getAppointmentCompletionFeedback(data.id, data.patient_id),
        supabase.rpc('get_patient_session_balances', {
          p_patient_ids: [appointment.patient_id],
        }),
      ]);

      if (sessionsRes.data) {
        setSessions(sessionsRes.data);
      }
      if (balanceRes.data?.[0]) {
        setBalance(balanceRes.data[0]);
      }
      setSuccessMessage(feedback.message);
    } else {
      setSuccessMessage('تم تحديث حالة الموعد.');
    }
  }

  async function handleSaveSessionNote(sessionId: string): Promise<void> {
    if (!patient) return;

    setSavingSessionNote(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmed = sessionNoteDraft.trim();
    const { error } = await supabase
      .from('sessions')
      .update({ notes: trimmed.length > 0 ? trimmed : null })
      .eq('id', sessionId);

    setSavingSessionNote(false);

    if (error) {
      setErrorMessage(
        mapClinicalErrorToArabic(error, 'تعذّر حفظ ملاحظات الجلسة.'),
      );
      return;
    }

    const { data: refreshed } = await supabase.rpc('list_patient_sessions', {
      p_patient_id: patient.id,
    });
    if (refreshed) {
      setSessions(refreshed);
    }

    setEditingSessionId(null);
    setSessionNoteDraft('');
    setSuccessMessage('تم حفظ ملاحظات الجلسة بنجاح.');
  }

  const tabs: { id: DetailTab; label: string }[] = [
    { id: 'details', label: 'بيانات' },
    { id: 'appointments', label: 'مواعيد' },
    { id: 'sessions', label: 'جلسات' },
    ...(canSeeMoneyTab
      ? [{ id: 'money' as const, label: 'الباقات والفلوس' }]
      : []),
    { id: 'files', label: 'الملفات' },
  ];

  const basePath = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;

  const shareReportUrl = activeReportLink
    ? `${window.location.origin}${basePath}r/${activeReportLink.token}`
    : null;

  return (
    <section aria-labelledby="patient-detail-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/patients"
          className="text-sm font-medium text-muted transition-colors hover:text-accent"
        >
          العودة إلى المرضى
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/patients/${patient.id}/report`}
            className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-paper"
          >
            تقرير للطباعة
          </Link>
          <WhatsAppButton
            phone={patient.phone}
            message={buildPatientGreetingMessage(patient.full_name)}
            label="واتساب"
            onError={(msg) => setErrorMessage(msg)}
          />
          {shareReportUrl && (
            <WhatsAppButton
              phone={patient.phone}
              message={buildReportShareMessage(patient.full_name, shareReportUrl)}
              label="إرسال التقرير عبر واتساب"
              onError={(msg) => setErrorMessage(msg)}
            />
          )}
        </div>
      </div>

      {/* Patient Header */}
      <header className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 id="patient-detail-heading" className="text-2xl font-bold text-ink">
                {patient.full_name}
              </h1>
              <StatusBadge isActive={patient.is_active} />
              <PackageBalanceBadge balance={balance} showPositive />
            </div>
            <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-xs text-muted">العمر</dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {calculateAgeLabel(patient.date_of_birth)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">رقم الهاتف</dt>
                <dd className="mt-0.5">
                  <PhoneLink phone={patient.phone} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">القسم</dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {patient.department ? DEPARTMENT_LABELS[patient.department] : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">الطبيب المحوّل</dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {patient.referring_doctor || '—'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </header>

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

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="أقسام ملف المريض"
        className="flex gap-1 border-b border-border"
      >
        {tabs.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setActiveTab(tab.id);
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              className={`min-h-[44px] border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                selected
                  ? 'border-accent text-accent'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: بيانات */}
      {activeTab === 'details' && (
        <div role="tabpanel" className="rounded-xl border border-border bg-surface p-5 sm:p-6">
          {canEdit ? (
            <form onSubmit={(e) => void handleSaveDetails(e)} className="space-y-4" noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="detail-full-name"
                    className="mb-1.5 block text-sm font-medium text-ink"
                  >
                    الاسم الكامل
                  </label>
                  <input
                    id="detail-full-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="detail-phone"
                    className="mb-1.5 block text-sm font-medium text-ink"
                  >
                    رقم الهاتف
                  </label>
                  <input
                    id="detail-phone"
                    type="tel"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-left text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="detail-dob"
                    className="mb-1.5 block text-sm font-medium text-ink"
                  >
                    تاريخ الميلاد
                  </label>
                  <input
                    id="detail-dob"
                    type="date"
                    dir="ltr"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-left text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="detail-gender"
                    className="mb-1.5 block text-sm font-medium text-ink"
                  >
                    النوع
                  </label>
                  <select
                    id="detail-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender | '')}
                    className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  >
                    <option value="">غير محدد</option>
                    {ALL_GENDERS.map((g) => (
                      <option key={g} value={g}>
                        {GENDER_LABELS[g]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="detail-department"
                    className="mb-1.5 block text-sm font-medium text-ink"
                  >
                    القسم
                  </label>
                  <select
                    id="detail-department"
                    value={department}
                    onChange={(e) =>
                      setDepartment(e.target.value as Department | '')
                    }
                    className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  >
                    <option value="">غير محدد</option>
                    {ALL_DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {DEPARTMENT_LABELS[d]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="detail-referring-doctor"
                    className="mb-1.5 block text-sm font-medium text-ink"
                  >
                    الطبيب المحوّل
                  </label>
                  <input
                    id="detail-referring-doctor"
                    type="text"
                    value={referringDoctor}
                    onChange={(e) => setReferringDoctor(e.target.value)}
                    className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="detail-notes"
                  className="mb-1.5 block text-sm font-medium text-ink"
                >
                  ملاحظات
                </label>
                <textarea
                  id="detail-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <input
                  id="detail-active"
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-border text-accent focus:ring-accent"
                />
                <label htmlFor="detail-active" className="text-sm text-ink">
                  ملف المريض نشط
                </label>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingDetails}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60 sm:w-auto"
                >
                  {savingDetails ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                </button>
              </div>
            </form>
          ) : (
            <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted">تاريخ الميلاد</dt>
                <dd className="mt-1 text-ink" dir="ltr">
                  {patient.date_of_birth ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">النوع</dt>
                <dd className="mt-1 text-ink">
                  {patient.gender ? GENDER_LABELS[patient.gender] : '—'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted">ملاحظات</dt>
                <dd className="mt-1 whitespace-pre-wrap leading-relaxed text-ink">
                  {patient.notes || 'لا توجد ملاحظات مسجّلة.'}
                </dd>
              </div>
            </dl>
          )}
        </div>
      )}

      {/* Tab 2: مواعيد */}
      {activeTab === 'appointments' && (
        <div role="tabpanel" className="space-y-3">
          {appointments.length === 0 ? (
            <div className="rounded-xl border border-border bg-surface p-8 text-center">
              <p className="text-sm text-muted">لا توجد مواعيد مسجّلة لهذا المريض.</p>
            </div>
          ) : (
            appointments.map((appt) => {
              const isBusy = busyAppointmentId === appt.id;
              return (
                <div
                  key={appt.id}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-ink">
                        {formatCairoDateTime(appt.starts_at)}
                      </p>
                      <AppointmentStatusBadge status={appt.status} />
                    </div>
                    <p className="text-xs text-muted">
                      الوقت: {formatCairoTimeRange(appt.starts_at, appt.duration_min)} (
                      {appt.duration_min} دقيقة)
                      {therapistNames.get(appt.therapist_id)
                        ? ` — الأخصائي: ${therapistNames.get(appt.therapist_id)}`
                        : ''}
                    </p>
                    {appt.notes && (
                      <p className="text-xs text-ink/80">{appt.notes}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <WhatsAppButton
                      phone={patient.phone}
                      message={buildAppointmentReminderMessage(
                        patient.full_name,
                        formatCairoDateTime(appt.starts_at),
                      )}
                      label="واتساب"
                      onError={(msg) => setErrorMessage(msg)}
                    />
                    {appt.status === 'completed' ? (
                      canSeeMoneyTab ? (
                        <button
                          type="button"
                          onClick={() => {
                            setErrorMessage(null);
                            setSuccessMessage(null);
                            setUndoTarget(appt);
                          }}
                          className="inline-flex min-h-[38px] items-center justify-center rounded-lg px-3 py-1.5 text-xs font-semibold text-danger transition-colors hover:bg-danger-soft"
                        >
                          تراجع عن الإتمام
                        </button>
                      ) : null
                    ) : (
                      <select
                        aria-label="تغيير حالة الموعد"
                        value={appt.status}
                        disabled={isBusy}
                        onChange={(e) =>
                          void handleAppointmentStatusChange(
                            appt,
                            e.target.value as AppointmentStatus,
                          )
                        }
                        className="min-h-[38px] rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-50"
                      >
                        {ALL_APPOINTMENT_STATUSES.map((statusOption) => (
                          <option key={statusOption} value={statusOption}>
                            {APPOINTMENT_STATUS_LABELS[statusOption]}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab 3: جلسات */}
      {activeTab === 'sessions' && (
        <div role="tabpanel" className="space-y-3">
          {sessions.length === 0 ? (
            <div className="rounded-xl border border-border bg-surface p-8 text-center">
              <p className="text-sm text-muted">
                لا توجد جلسات مكتملة لهذا المريض بعد.
              </p>
            </div>
          ) : (
            sessions.map((sessionItem) => {
              const canEditNotes =
                canSeeMoneyTab ||
                (profile.role === 'therapist' &&
                  sessionItem.therapist_id === profile.id);
              const isEditing = editingSessionId === sessionItem.id;
              const therapistLabel =
                sessionItem.therapist_name ||
                therapistNames.get(sessionItem.therapist_id) ||
                null;

              return (
                <div
                  key={sessionItem.id}
                  className="rounded-xl border border-border bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-md bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
                        جلسة رقم {sessionItem.session_no}
                      </span>
                      {sessionItem.package_id ? (
                        <span className="inline-flex items-center rounded-md border border-border bg-paper px-2 py-0.5 text-xs text-muted">
                          ضمن باقة
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-md border border-danger-border bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">
                          غير مدفوعة
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-muted">
                      {formatCairoDateTime(sessionItem.done_at)}
                    </span>
                  </div>

                  {therapistLabel && (
                    <p className="mt-2 text-xs text-muted">
                      الأخصائي: {therapistLabel}
                    </p>
                  )}

                  {isEditing ? (
                    <div className="mt-3 space-y-2.5">
                      <label
                        htmlFor={`session-note-${sessionItem.id}`}
                        className="block text-xs font-medium text-ink"
                      >
                        ملاحظات الجلسة
                      </label>
                      <textarea
                        id={`session-note-${sessionItem.id}`}
                        rows={3}
                        value={sessionNoteDraft}
                        onChange={(e) => setSessionNoteDraft(e.target.value)}
                        placeholder="اكتب ملاحظات الجلسة والتقدم العلاجي..."
                        className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={savingSessionNote}
                          onClick={() => void handleSaveSessionNote(sessionItem.id)}
                          className="inline-flex min-h-[36px] items-center justify-center rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
                        >
                          {savingSessionNote ? 'جاري الحفظ...' : 'حفظ الملاحظات'}
                        </button>
                        <button
                          type="button"
                          disabled={savingSessionNote}
                          onClick={() => {
                            setEditingSessionId(null);
                            setSessionNoteDraft('');
                          }}
                          className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-paper disabled:opacity-50"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2.5 space-y-2">
                      {sessionItem.notes ? (
                        <p className="whitespace-pre-wrap text-sm text-ink">
                          {sessionItem.notes}
                        </p>
                      ) : (
                        <p className="text-xs text-muted">
                          لا توجد ملاحظات مسجّلة لهذه الجلسة.
                        </p>
                      )}

                      {sessionItem.notes_updated_at && (
                        <p className="text-[11px] text-muted">
                          آخر تعديل
                          {sessionItem.notes_updated_by_name
                            ? ` بواسطة ${sessionItem.notes_updated_by_name}`
                            : ''}{' '}
                          — {formatCairoDateTime(sessionItem.notes_updated_at)}
                        </p>
                      )}

                      {canEditNotes && (
                        <div>
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMessage(null);
                              setSuccessMessage(null);
                              setEditingSessionId(sessionItem.id);
                              setSessionNoteDraft(sessionItem.notes ?? '');
                            }}
                            className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-border bg-surface px-3 py-1 text-xs font-medium text-ink transition-colors hover:bg-paper"
                          >
                            {sessionItem.notes ? 'تعديل الملاحظات' : 'إضافة ملاحظة'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab 4: الباقات والفلوس (owner and admin only) */}
      {canSeeMoneyTab && activeTab === 'money' && (
        <PatientMoneyTab
          patientId={patient.id}
          callerId={profile.id}
          callerRole={profile.role}
          onBalanceChanged={() => {
            void supabase
              .rpc('get_patient_session_balances', { p_patient_ids: [patient.id] })
              .then(({ data }) => {
                if (data?.[0]) {
                  setBalance(data[0]);
                }
              });
          }}
        />
      )}

      {/* Tab 5: الملفات */}
      {activeTab === 'files' && (
        <PatientFilesTab
          patientId={patient.id}
          callerId={profile.id}
          callerRole={profile.role}
        />
      )}

      {canSeeMoneyTab && (
        <UndoCompletionDialog
          appointment={undoTarget}
          onClose={() => setUndoTarget(null)}
          onUndone={(updated) => {
            setAppointments((prev) =>
              prev.map((row) => (row.id === updated.id ? updated : row)),
            );
            setSuccessMessage(
              'تم التراجع عن إتمام الموعد وحذف الجلسة وإعادة رصيد الباقة.',
            );
            void Promise.all([
              supabase.rpc('list_patient_sessions', { p_patient_id: patient.id }),
              supabase.rpc('get_patient_session_balances', {
                p_patient_ids: [patient.id],
              }),
            ]).then(([sessionsRes, balanceRes]) => {
              if (sessionsRes.data) setSessions(sessionsRes.data);
              if (balanceRes.data?.[0]) setBalance(balanceRes.data[0]);
            });
          }}
        />
      )}
    </section>
  );
}
