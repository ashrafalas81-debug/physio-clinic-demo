import {
  addDaysToDateString,
  cairoDateTimeToUtcIso,
  getCairoTodayDateString,
  rangesOverlap,
} from './cairoTime';
import type {
  Appointment,
  AppointmentInsert,
  AppointmentUpdate,
  CreateStaffPayload,
  MoneySummary,
  PackageInsert,
  PackageRecord,
  PackageUpdate,
  PackageUsage,
  Patient,
  PatientFileInsert,
  PatientFileRecord,
  PatientInsert,
  PatientPaidTotal,
  PatientSessionBalance,
  PatientSessionDetail,
  PatientUpdate,
  PaymentInsert,
  PaymentRecord,
  PaymentUpdate,
  Profile,
  ProfileUpdate,
  ReportLinkInsert,
  ReportLinkRecord,
  SessionRecord,
  SharedReportData,
  StaffRole,
  TherapistSummary,
} from '../types/database';

const DEMO_STORAGE_KEY = 'ahram_demo_role';
export type DemoRole = 'owner' | 'reception' | 'therapist';

export const DEMO_USERS: Record<DemoRole, { email: string; profile: Profile }> = {
  owner: {
    email: 'owner@alahram-physio.com',
    profile: {
      id: '11111111-1111-4111-8111-111111111111',
      full_name: 'د. أشرف علي',
      role: 'owner',
      phone: '01001234567',
      is_active: true,
      created_at: '2026-01-01T08:00:00.000Z',
    },
  },
  reception: {
    email: 'reception@alahram-physio.com',
    profile: {
      id: '22222222-2222-4222-8222-222222222222',
      full_name: 'منة الله طارق',
      role: 'reception',
      phone: '01112345678',
      is_active: true,
      created_at: '2026-01-02T08:00:00.000Z',
    },
  },
  therapist: {
    email: 'therapist@alahram-physio.com',
    profile: {
      id: '33333333-3333-4333-8333-333333333333',
      full_name: 'د. سارة محمود',
      role: 'therapist',
      phone: '01223456789',
      is_active: true,
      created_at: '2026-01-03T08:00:00.000Z',
    },
  },
};

export function isValidDemoRole(value: string | null): value is DemoRole {
  return value === 'owner' || value === 'reception' || value === 'therapist';
}

export function getActiveDemoRole(): DemoRole | null {
  if (typeof window === 'undefined') return null;

  const params = new URLSearchParams(window.location.search);
  const urlDemo = params.get('demo');
  if (isValidDemoRole(urlDemo)) {
    window.localStorage.setItem(DEMO_STORAGE_KEY, urlDemo);
    return urlDemo;
  }

  const stored = window.localStorage.getItem(DEMO_STORAGE_KEY);
  return isValidDemoRole(stored) ? stored : null;
}

export function setActiveDemoRole(role: DemoRole | null): void {
  if (typeof window === 'undefined') return;
  if (role) {
    window.localStorage.setItem(DEMO_STORAGE_KEY, role);
  } else {
    window.localStorage.removeItem(DEMO_STORAGE_KEY);
  }
}

interface DemoDbState {
  profiles: Profile[];
  patients: Patient[];
  appointments: Appointment[];
  sessions: SessionRecord[];
  packages: PackageRecord[];
  payments: PaymentRecord[];
  patient_files: PatientFileRecord[];
  report_links: ReportLinkRecord[];
  fileBlobs: Record<string, string>;
}

function createInitialState(): DemoDbState {
  const today = getCairoTodayDateString();
  const yesterday = addDaysToDateString(today, -1);
  const twoDaysAgo = addDaysToDateString(today, -2);
  const tomorrow = addDaysToDateString(today, 1);

  const therapist2: Profile = {
    id: '44444444-4444-4444-8444-444444444444',
    full_name: 'د. كريم حسن',
    role: 'therapist',
    phone: '01098765432',
    is_active: true,
    created_at: '2026-01-04T08:00:00.000Z',
  };

  const p1 = 'aaaa1111-1111-4111-8111-111111111111';
  const p2 = 'aaaa2222-2222-4222-8222-222222222222';
  const p3 = 'aaaa3333-3333-4333-8333-333333333333';

  const pkg1 = 'bbbb1111-1111-4111-8111-111111111111';
  const pkg2 = 'bbbb2222-2222-4222-8222-222222222222';

  const appt1 = 'cccc1111-1111-4111-8111-111111111111';
  const appt2 = 'cccc2222-2222-4222-8222-222222222222';
  const appt3 = 'cccc3333-3333-4333-8333-333333333333';
  const appt4 = 'cccc4444-4444-4444-8444-444444444444';
  const appt5 = 'cccc5555-5555-4555-8555-555555555555';

  return {
    profiles: [
      DEMO_USERS.owner.profile,
      DEMO_USERS.reception.profile,
      DEMO_USERS.therapist.profile,
      therapist2,
    ],
    patients: [
      {
        id: p1,
        full_name: 'أحمد محمد عبد الرحمن',
        phone: '01012345678',
        date_of_birth: '1988-05-14',
        gender: 'male',
        department: 'physio',
        referring_doctor: 'د. هشام النجار (عظام)',
        notes: 'تأهيل ما بعد عملية الرباط الصليبي الأمامي — الركبة اليمنى.',
        is_active: true,
        created_by: DEMO_USERS.reception.profile.id,
        created_at: `${twoDaysAgo}T09:00:00.000Z`,
      },
      {
        id: p2,
        full_name: 'فاطمة السيد محمود',
        phone: '01123456789',
        date_of_birth: '1976-11-22',
        gender: 'female',
        department: 'physio',
        referring_doctor: 'د. منال شوقي (مخ وأعصاب)',
        notes: 'آلام أسفل الظهر وانزلاق غضروفي قطني L4-L5.',
        is_active: true,
        created_by: DEMO_USERS.reception.profile.id,
        created_at: `${twoDaysAgo}T10:00:00.000Z`,
      },
      {
        id: p3,
        full_name: 'يوسف خالد إبراهيم',
        phone: '01234567890',
        date_of_birth: '2020-03-10',
        gender: 'male',
        department: 'pediatric',
        referring_doctor: 'د. نجلاء فؤاد (أطفال)',
        notes: 'برنامج تنمية مهارات حركية وتوازن.',
        is_active: true,
        created_by: DEMO_USERS.owner.profile.id,
        created_at: `${yesterday}T11:00:00.000Z`,
      },
    ],
    appointments: [
      {
        id: appt1,
        patient_id: p1,
        therapist_id: DEMO_USERS.therapist.profile.id,
        starts_at: cairoDateTimeToUtcIso(yesterday, '11:00'),
        duration_min: 45,
        status: 'completed',
        notes: 'تمارين تقوية عضلات الفخذ الأمامية',
        created_by: DEMO_USERS.reception.profile.id,
        created_at: `${twoDaysAgo}T12:00:00.000Z`,
      },
      {
        id: appt2,
        patient_id: p1,
        therapist_id: DEMO_USERS.therapist.profile.id,
        starts_at: cairoDateTimeToUtcIso(today, '11:00'),
        duration_min: 45,
        status: 'arrived',
        notes: 'متابعة مدى حركة الركبة',
        created_by: DEMO_USERS.reception.profile.id,
        created_at: `${yesterday}T12:00:00.000Z`,
      },
      {
        id: appt3,
        patient_id: p2,
        therapist_id: DEMO_USERS.therapist.profile.id,
        starts_at: cairoDateTimeToUtcIso(today, '13:00'),
        duration_min: 45,
        status: 'scheduled',
        notes: 'جلسة شد فقرات وتمارين إطالة',
        created_by: DEMO_USERS.reception.profile.id,
        created_at: `${yesterday}T13:00:00.000Z`,
      },
      {
        id: appt4,
        patient_id: p3,
        therapist_id: therapist2.id,
        starts_at: cairoDateTimeToUtcIso(today, '15:00'),
        duration_min: 60,
        status: 'scheduled',
        notes: 'تقييم توازن حركي',
        created_by: DEMO_USERS.reception.profile.id,
        created_at: `${yesterday}T14:00:00.000Z`,
      },
      {
        id: appt5,
        patient_id: p1,
        therapist_id: DEMO_USERS.therapist.profile.id,
        starts_at: cairoDateTimeToUtcIso(tomorrow, '12:00'),
        duration_min: 45,
        status: 'scheduled',
        notes: null,
        created_by: DEMO_USERS.reception.profile.id,
        created_at: `${today}T08:00:00.000Z`,
      },
    ],
    sessions: [
      {
        id: 'dddd1111-1111-4111-8111-111111111111',
        patient_id: p1,
        therapist_id: DEMO_USERS.therapist.profile.id,
        appointment_id: appt1,
        package_id: pkg1,
        session_no: 1,
        done_at: cairoDateTimeToUtcIso(yesterday, '11:00'),
        notes: 'استجابة جيدة للتمارين، تحسن ملحوظ في ثني الركبة إلى 110 درجة.',
        notes_updated_by: DEMO_USERS.therapist.profile.id,
        notes_updated_at: cairoDateTimeToUtcIso(yesterday, '12:00'),
      },
    ],
    packages: [
      {
        id: pkg1,
        patient_id: p1,
        title: 'باقة تأهيل الركبة (10 جلسات)',
        total_sessions: 10,
        price: '3500.00',
        started_at: twoDaysAgo,
        is_active: true,
        created_by: DEMO_USERS.owner.profile.id,
        created_at: `${twoDaysAgo}T09:15:00.000Z`,
      },
      {
        id: pkg2,
        patient_id: p2,
        title: 'باقة علاج آلام الظهر (جلسة متبقية)',
        total_sessions: 1,
        price: '400.00',
        started_at: yesterday,
        is_active: true,
        created_by: DEMO_USERS.owner.profile.id,
        created_at: `${yesterday}T09:15:00.000Z`,
      },
    ],
    payments: [
      {
        id: 'eeee1111-1111-4111-8111-111111111111',
        patient_id: p1,
        package_id: pkg1,
        amount: '2000.00',
        method: 'cash',
        paid_at: cairoDateTimeToUtcIso(today, '10:15'),
        note: 'دفعة أولى من الباقة',
        is_void: false,
        voided_by: null,
        void_reason: null,
        created_by: DEMO_USERS.reception.profile.id,
        created_at: cairoDateTimeToUtcIso(today, '10:15'),
      },
      {
        id: 'eeee2222-2222-4222-8222-222222222222',
        patient_id: p2,
        package_id: pkg2,
        amount: '400.00',
        method: 'transfer',
        paid_at: cairoDateTimeToUtcIso(today, '11:30'),
        note: 'تحويل إنستا باي',
        is_void: false,
        voided_by: null,
        void_reason: null,
        created_by: DEMO_USERS.reception.profile.id,
        created_at: cairoDateTimeToUtcIso(today, '11:30'),
      },
    ],
    patient_files: [],
    report_links: [
      {
        token: '99999999-9999-4999-8999-999999999999',
        patient_id: p1,
        created_by: DEMO_USERS.owner.profile.id,
        expires_at: `${addDaysToDateString(today, 14)}T23:59:59.000Z`,
        created_at: `${today}T09:00:00.000Z`,
      },
    ],
    fileBlobs: {},
  };
}

let dbState: DemoDbState = createInitialState();

function currentProfile(): Profile | null {
  const role = getActiveDemoRole();
  if (!role) return null;
  const user = DEMO_USERS[role].profile;
  return dbState.profiles.find((p) => p.id === user.id) ?? user;
}

function therapistHasPatient(therapistId: string, patientId: string): boolean {
  return dbState.appointments.some(
    (a) => a.therapist_id === therapistId && a.patient_id === patientId,
  );
}

function sumCents(values: Array<string | number>): string {
  let total = 0;
  for (const val of values) {
    const [intRaw = '0', fracRaw = ''] = String(val).trim().split('.');
    const cents =
      Number.parseInt(intRaw, 10) * 100 +
      Number.parseInt(fracRaw.padEnd(2, '0').slice(0, 2), 10);
    total += cents;
  }
  const sign = total < 0 ? '-' : '';
  const abs = Math.abs(total);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `demo-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

type QueryFilter =
  | { op: 'eq'; col: string; val: unknown }
  | { op: 'neq'; col: string; val: unknown }
  | { op: 'gte'; col: string; val: string }
  | { op: 'lt'; col: string; val: string }
  | { op: 'gt'; col: string; val: string };

class DemoQueryBuilder {
  private table: string;
  private mode: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: unknown = null;
  private filters: QueryFilter[] = [];
  private orderBy: { col: string; ascending: boolean } | null = null;
  private limitCount: number | null = null;
  private singleMode: 'none' | 'single' | 'maybeSingle' = 'none';

  constructor(table: string) {
    this.table = table;
  }

  select(_cols?: string): this {
    return this;
  }

  insert(values: unknown): this {
    this.mode = 'insert';
    this.payload = values;
    return this;
  }

  update(values: unknown): this {
    this.mode = 'update';
    this.payload = values;
    return this;
  }

  delete(): this {
    this.mode = 'delete';
    return this;
  }

  eq(col: string, val: unknown): this {
    this.filters.push({ op: 'eq', col, val });
    return this;
  }

  neq(col: string, val: unknown): this {
    this.filters.push({ op: 'neq', col, val });
    return this;
  }

  gte(col: string, val: string): this {
    this.filters.push({ op: 'gte', col, val });
    return this;
  }

  lt(col: string, val: string): this {
    this.filters.push({ op: 'lt', col, val });
    return this;
  }

  gt(col: string, val: string): this {
    this.filters.push({ op: 'gt', col, val });
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }): this {
    this.orderBy = { col, ascending: opts?.ascending ?? true };
    return this;
  }

  limit(n: number): this {
    this.limitCount = n;
    return this;
  }

  single(): Promise<{ data: unknown; error: { code?: string; message: string } | null }> {
    this.singleMode = 'single';
    return this.execute();
  }

  maybeSingle(): Promise<{ data: unknown; error: { code?: string; message: string } | null }> {
    this.singleMode = 'maybeSingle';
    return this.execute();
  }

  then<TResult1 = { data: unknown; error: { code?: string; message: string } | null }, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: { code?: string; message: string } | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private applyFilters<T extends Record<string, unknown>>(rows: T[]): T[] {
    return rows.filter((row) =>
      this.filters.every((f) => {
        const val = row[f.col];
        if (f.op === 'eq') return val === f.val;
        if (f.op === 'neq') return val !== f.val;
        if (f.op === 'gte') return typeof val === 'string' && val >= f.val;
        if (f.op === 'lt') return typeof val === 'string' && val < f.val;
        if (f.op === 'gt') return typeof val === 'string' && val > f.val;
        return true;
      }),
    );
  }

  private finalize(rows: unknown[]): { data: unknown; error: { code?: string; message: string } | null } {
    if (this.orderBy) {
      const { col, ascending } = this.orderBy;
      rows = [...rows].sort((a, b) => {
        const av = (a as Record<string, unknown>)[col];
        const bv = (b as Record<string, unknown>)[col];
        if (av === bv) return 0;
        const cmp = String(av ?? '') < String(bv ?? '') ? -1 : 1;
        return ascending ? cmp : -cmp;
      });
    }
    if (this.limitCount !== null) {
      rows = rows.slice(0, this.limitCount);
    }
    if (this.singleMode === 'single') {
      return { data: rows[0] ?? null, error: rows[0] ? null : { message: 'Row not found' } };
    }
    if (this.singleMode === 'maybeSingle') {
      return { data: rows[0] ?? null, error: null };
    }
    return { data: rows, error: null };
  }

  private async execute(): Promise<{ data: unknown; error: { code?: string; message: string } | null }> {
    const caller = currentProfile();
    const role = caller?.role;

    if (this.mode === 'select') {
      if (this.table === 'profiles') {
        const visible =
          role === 'owner' || role === 'admin'
            ? dbState.profiles
            : dbState.profiles.filter((p) => p.id === caller?.id);
        return this.finalize(this.applyFilters(visible));
      }
      if (this.table === 'patients') {
        const visible =
          role === 'therapist' && caller
            ? dbState.patients.filter((p) => therapistHasPatient(caller.id, p.id))
            : dbState.patients;
        return this.finalize(this.applyFilters(visible));
      }
      if (this.table === 'appointments') {
        const visible =
          role === 'therapist' && caller
            ? dbState.appointments.filter((a) => a.therapist_id === caller.id)
            : dbState.appointments;
        return this.finalize(this.applyFilters(visible));
      }
      if (this.table === 'sessions') {
        const visible =
          role === 'therapist' && caller
            ? dbState.sessions.filter((s) => s.therapist_id === caller.id)
            : dbState.sessions;
        return this.finalize(this.applyFilters(visible));
      }
      if (this.table === 'packages') {
        if (role === 'therapist') return this.finalize([]);
        return this.finalize(this.applyFilters(dbState.packages));
      }
      if (this.table === 'payments') {
        if (role === 'therapist') return this.finalize([]);
        return this.finalize(this.applyFilters(dbState.payments));
      }
      if (this.table === 'patient_files') {
        const visible =
          role === 'therapist' && caller
            ? dbState.patient_files.filter((f) => therapistHasPatient(caller.id, f.patient_id))
            : dbState.patient_files;
        return this.finalize(this.applyFilters(visible));
      }
      if (this.table === 'report_links') {
        return this.finalize(this.applyFilters(dbState.report_links));
      }
    }

    if (this.mode === 'insert') {
      if (this.table === 'patients') {
        const p = this.payload as PatientInsert;
        const created: Patient = {
          id: makeUuid(),
          full_name: p.full_name,
          phone: p.phone ?? null,
          date_of_birth: p.date_of_birth ?? null,
          gender: p.gender ?? null,
          department: p.department ?? null,
          referring_doctor: p.referring_doctor ?? null,
          notes: p.notes ?? null,
          is_active: p.is_active ?? true,
          created_by: p.created_by ?? caller?.id ?? null,
          created_at: new Date().toISOString(),
        };
        dbState.patients = [created, ...dbState.patients];
        return this.finalize([created]);
      }

      if (this.table === 'appointments') {
        const a = this.payload as AppointmentInsert;
        const startMs = new Date(a.starts_at).getTime();
        const dur = a.duration_min ?? 45;
        const endMs = startMs + dur * 60000;
        const clash = dbState.appointments.some((existing) => {
          if (existing.therapist_id !== a.therapist_id || existing.status === 'cancelled') {
            return false;
          }
          const eStart = new Date(existing.starts_at).getTime();
          const eEnd = eStart + existing.duration_min * 60000;
          return rangesOverlap(startMs, endMs, eStart, eEnd);
        });
        if (clash) {
          return {
            data: null,
            error: { code: '23P01', message: 'appointments_no_overlap' },
          };
        }
        const created: Appointment = {
          id: makeUuid(),
          patient_id: a.patient_id,
          therapist_id: a.therapist_id,
          starts_at: a.starts_at,
          duration_min: dur,
          status: a.status ?? 'scheduled',
          notes: a.notes ?? null,
          created_by: a.created_by ?? caller?.id ?? null,
          created_at: new Date().toISOString(),
        };
        dbState.appointments = [...dbState.appointments, created];
        return this.finalize([created]);
      }

      if (this.table === 'packages') {
        const pkg = this.payload as PackageInsert;
        const created: PackageRecord = {
          id: makeUuid(),
          patient_id: pkg.patient_id,
          title: pkg.title ?? 'باقة جلسات',
          total_sessions: pkg.total_sessions,
          price: pkg.price,
          started_at: pkg.started_at ?? getCairoTodayDateString(),
          is_active: pkg.is_active ?? true,
          created_by: pkg.created_by ?? caller?.id ?? null,
          created_at: new Date().toISOString(),
        };
        dbState.packages = [created, ...dbState.packages];
        return this.finalize([created]);
      }

      if (this.table === 'payments') {
        const pay = this.payload as PaymentInsert;
        const created: PaymentRecord = {
          id: makeUuid(),
          patient_id: pay.patient_id,
          package_id: pay.package_id ?? null,
          amount: pay.amount,
          method: pay.method,
          paid_at: pay.paid_at ?? new Date().toISOString(),
          note: pay.note ?? null,
          is_void: false,
          voided_by: null,
          void_reason: null,
          created_by: pay.created_by ?? caller?.id ?? null,
          created_at: new Date().toISOString(),
        };
        dbState.payments = [created, ...dbState.payments];
        return this.finalize([created]);
      }

      if (this.table === 'patient_files') {
        const f = this.payload as PatientFileInsert;
        const created: PatientFileRecord = {
          id: makeUuid(),
          patient_id: f.patient_id,
          session_id: f.session_id ?? null,
          uploaded_by: f.uploaded_by ?? caller?.id ?? null,
          file_path: f.file_path,
          file_name: f.file_name,
          mime_type: f.mime_type ?? null,
          size_bytes: f.size_bytes ?? null,
          note: f.note ?? null,
          created_at: new Date().toISOString(),
        };
        dbState.patient_files = [created, ...dbState.patient_files];
        return this.finalize([created]);
      }

      if (this.table === 'report_links') {
        const rl = this.payload as ReportLinkInsert;
        const created: ReportLinkRecord = {
          token: makeUuid(),
          patient_id: rl.patient_id,
          created_by: rl.created_by ?? caller?.id ?? null,
          expires_at:
            rl.expires_at ??
            `${addDaysToDateString(getCairoTodayDateString(), 14)}T23:59:59.000Z`,
          created_at: new Date().toISOString(),
        };
        dbState.report_links = [created, ...dbState.report_links];
        return this.finalize([created]);
      }
    }

    if (this.mode === 'update') {
      if (this.table === 'profiles') {
        const patch = this.payload as ProfileUpdate;
        const targets = this.applyFilters(dbState.profiles);
        const updated: Profile[] = [];
        for (const t of targets) {
          Object.assign(t, patch);
          updated.push({ ...t });
        }
        return this.finalize(updated);
      }

      if (this.table === 'patients') {
        const patch = this.payload as PatientUpdate;
        const targets = this.applyFilters(dbState.patients);
        const updated: Patient[] = [];
        for (const t of targets) {
          Object.assign(t, patch);
          updated.push({ ...t });
        }
        return this.finalize(updated);
      }

      if (this.table === 'appointments') {
        const patch = this.payload as AppointmentUpdate;
        const targets = this.applyFilters(dbState.appointments);
        const updated: Appointment[] = [];
        for (const t of targets) {
          const prevStatus = t.status;
          Object.assign(t, patch);
          if (t.status === 'completed' && prevStatus !== 'completed') {
            const exists = dbState.sessions.some((s) => s.appointment_id === t.id);
            if (!exists) {
              const patientSessions = dbState.sessions.filter(
                (s) => s.patient_id === t.patient_id,
              );
              const nextNo =
                patientSessions.reduce((m, s) => Math.max(m, s.session_no), 0) + 1;
              const eligiblePkg = dbState.packages
                .filter((pkg) => pkg.patient_id === t.patient_id && pkg.is_active)
                .sort((a, b) => a.started_at.localeCompare(b.started_at))
                .find((pkg) => {
                  const used = dbState.sessions.filter(
                    (s) => s.package_id === pkg.id,
                  ).length;
                  return pkg.total_sessions > used;
                });
              dbState.sessions = [
                ...dbState.sessions,
                {
                  id: makeUuid(),
                  patient_id: t.patient_id,
                  therapist_id: t.therapist_id,
                  appointment_id: t.id,
                  package_id: eligiblePkg?.id ?? null,
                  session_no: nextNo,
                  done_at: t.starts_at,
                  notes: t.notes,
                  notes_updated_by: null,
                  notes_updated_at: null,
                },
              ];
            }
          }
          updated.push({ ...t });
        }
        return this.finalize(updated);
      }

      if (this.table === 'sessions') {
        const patch = this.payload as { notes?: string | null };
        const targets = this.applyFilters(dbState.sessions);
        const updated: SessionRecord[] = [];
        for (const t of targets) {
          t.notes = patch.notes ?? null;
          t.notes_updated_by = caller?.id ?? null;
          t.notes_updated_at = new Date().toISOString();
          updated.push({ ...t });
        }
        return this.finalize(updated);
      }

      if (this.table === 'packages') {
        const patch = this.payload as PackageUpdate;
        const targets = this.applyFilters(dbState.packages);
        const updated: PackageRecord[] = [];
        for (const t of targets) {
          Object.assign(t, patch);
          updated.push({ ...t });
        }
        return this.finalize(updated);
      }

      if (this.table === 'payments') {
        const patch = this.payload as PaymentUpdate;
        const targets = this.applyFilters(dbState.payments);
        const updated: PaymentRecord[] = [];
        for (const t of targets) {
          Object.assign(t, patch);
          if (patch.is_void) {
            t.voided_by = caller?.id ?? null;
          }
          updated.push({ ...t });
        }
        return this.finalize(updated);
      }
    }

    if (this.mode === 'delete' && this.table === 'patient_files') {
      const targets = new Set(this.applyFilters(dbState.patient_files).map((f) => f.id));
      dbState.patient_files = dbState.patient_files.filter((f) => !targets.has(f.id));
      return { data: null, error: null };
    }

    return { data: [], error: null };
  }
}

export async function runDemoRpc(
  fn: string,
  args?: Record<string, unknown>,
): Promise<{ data: unknown; error: { code?: string; message: string } | null }> {
  const caller = currentProfile();
  const role = caller?.role;

  if (fn === 'list_therapists') {
    const list: TherapistSummary[] = dbState.profiles
      .filter((p) => p.role === 'therapist')
      .map((p) => ({ id: p.id, full_name: p.full_name, is_active: p.is_active }));
    return { data: list, error: null };
  }

  if (fn === 'get_patient_session_balances') {
    const ids = (args?.p_patient_ids as string[] | null | undefined) ?? null;
    const targetPatients = ids
      ? dbState.patients.filter((p) => ids.includes(p.id))
      : dbState.patients;
    const rows: PatientSessionBalance[] = targetPatients.map((pt) => {
      const pkgs = dbState.packages.filter((p) => p.patient_id === pt.id);
      let total = 0;
      let used = 0;
      let remaining = 0;
      let activeCount = 0;
      for (const pkg of pkgs) {
        if (pkg.is_active) activeCount += 1;
        const pkgUsed = dbState.sessions.filter((s) => s.package_id === pkg.id).length;
        total += pkg.total_sessions;
        used += pkgUsed;
        remaining += Math.max(pkg.total_sessions - pkgUsed, 0);
      }
      return {
        patient_id: pt.id,
        active_package_count: activeCount,
        total_sessions: total,
        used_sessions: used,
        remaining_sessions: remaining,
      };
    });
    return { data: rows, error: null };
  }

  if (fn === 'get_patient_package_usage') {
    const pid = String(args?.p_patient_id ?? '');
    const rows: PackageUsage[] = dbState.packages
      .filter((p) => p.patient_id === pid)
      .map((pkg) => {
        const used = dbState.sessions.filter((s) => s.package_id === pkg.id).length;
        return {
          package_id: pkg.id,
          used_sessions: used,
          remaining_sessions: Math.max(pkg.total_sessions - used, 0),
        };
      });
    return { data: rows, error: null };
  }

  if (fn === 'get_patient_paid_total') {
    if (role !== 'owner' && role !== 'admin' && role !== 'reception') {
      return { data: null, error: { code: '42501', message: 'Unauthorized' } };
    }
    const pid = String(args?.p_patient_id ?? '');
    const paid = sumCents(
      dbState.payments
        .filter((p) => p.patient_id === pid && !p.is_void)
        .map((p) => p.amount),
    );
    const pkgTotal = sumCents(
      dbState.packages.filter((p) => p.patient_id === pid).map((p) => p.price),
    );
    const unpaid = dbState.sessions.filter(
      (s) => s.patient_id === pid && s.package_id === null,
    ).length;
    const result: PatientPaidTotal[] = [
      { paid_total: paid, packages_total: pkgTotal, unpaid_sessions_count: unpaid },
    ];
    return { data: result, error: null };
  }

  if (fn === 'get_money_summary') {
    if (role !== 'owner' && role !== 'admin') {
      return {
        data: null,
        error: { code: '42501', message: 'Only owner or admin can view revenue summaries' },
      };
    }
    const validPayments = dbState.payments.filter((p) => !p.is_void);
    const todayStr = getCairoTodayDateString();
    const monthPrefix = todayStr.slice(0, 7);
    const todayRev = sumCents(
      validPayments
        .filter((p) => p.paid_at.slice(0, 10) === todayStr)
        .map((p) => p.amount),
    );
    const monthRev = sumCents(
      validPayments
        .filter((p) => p.paid_at.slice(0, 7) === monthPrefix)
        .map((p) => p.amount),
    );
    const allPkg = sumCents(dbState.packages.map((p) => p.price));
    const allPaid = sumCents(validPayments.map((p) => p.amount));
    const diff = Number(allPkg) - Number(allPaid);
    const outstanding = diff > 0 ? diff.toFixed(2) : '0.00';
    const unpaidCount = dbState.sessions.filter((s) => s.package_id === null).length;
    const summary: MoneySummary[] = [
      {
        today_revenue: todayRev,
        month_revenue: monthRev,
        outstanding_balance: outstanding,
        unpaid_sessions_count: unpaidCount,
      },
    ];
    return { data: summary, error: null };
  }

  if (fn === 'correct_payment_amount') {
    if (role !== 'owner' && role !== 'admin') {
      return {
        data: null,
        error: { code: '42501', message: 'Only owner or admin can correct a payment amount' },
      };
    }
    const pid = String(args?.payment_id ?? '');
    const newAmt = String(args?.new_amount ?? '');
    const target = dbState.payments.find((p) => p.id === pid);
    if (!target || target.is_void) {
      return { data: null, error: { code: '42501', message: 'Voided payments cannot be modified' } };
    }
    target.amount = newAmt;
    return { data: { ...target }, error: null };
  }

  if (fn === 'undo_appointment_completion') {
    if (role !== 'owner' && role !== 'admin') {
      return {
        data: null,
        error: { code: '42501', message: 'Only owner or admin can undo appointment completion' },
      };
    }
    const aid = String(args?.p_appointment_id ?? '');
    const nextStatus = args?.p_new_status as 'scheduled' | 'cancelled';
    const target = dbState.appointments.find((a) => a.id === aid);
    if (!target) {
      return { data: null, error: { code: 'P0002', message: 'Appointment not found' } };
    }
    dbState.sessions = dbState.sessions.filter((s) => s.appointment_id !== aid);
    target.status = nextStatus;
    return { data: { ...target }, error: null };
  }

  if (fn === 'list_patient_sessions') {
    const pid = String(args?.p_patient_id ?? '');
    const list = dbState.sessions
      .filter(
        (s) =>
          s.patient_id === pid &&
          (role !== 'therapist' || s.therapist_id === caller?.id),
      )
      .sort((a, b) => b.session_no - a.session_no)
      .map<PatientSessionDetail>((s) => ({
        id: s.id,
        patient_id: s.patient_id,
        therapist_id: s.therapist_id,
        appointment_id: s.appointment_id,
        package_id: s.package_id,
        session_no: s.session_no,
        done_at: s.done_at,
        notes: s.notes,
        notes_updated_by: s.notes_updated_by ?? null,
        notes_updated_at: s.notes_updated_at ?? null,
        therapist_name:
          dbState.profiles.find((p) => p.id === s.therapist_id)?.full_name ?? null,
        notes_updated_by_name:
          dbState.profiles.find((p) => p.id === s.notes_updated_by)?.full_name ??
          null,
      }));
    return { data: list, error: null };
  }

  if (fn === 'get_shared_report') {
    const token = String(args?.p_token ?? '');
    const link = dbState.report_links.find(
      (rl) => rl.token === token && rl.expires_at > new Date().toISOString(),
    );
    if (!link) {
      return {
        data: null,
        error: { code: 'P0002', message: 'Report link is invalid or expired' },
      };
    }
    const patient = dbState.patients.find((p) => p.id === link.patient_id);
    if (!patient) {
      return {
        data: null,
        error: { code: 'P0002', message: 'Report link is invalid or expired' },
      };
    }
    const sessions = dbState.sessions
      .filter((s) => s.patient_id === patient.id)
      .sort((a, b) => a.session_no - b.session_no);
    const primaryTherapistId =
      sessions[sessions.length - 1]?.therapist_id ??
      dbState.appointments.find((a) => a.patient_id === patient.id)?.therapist_id ??
      null;
    const report: SharedReportData = {
      patient_name: patient.full_name,
      date_of_birth: patient.date_of_birth,
      phone: patient.phone,
      department: patient.department,
      referring_doctor: patient.referring_doctor,
      notes: patient.notes,
      therapist_name:
        dbState.profiles.find((p) => p.id === primaryTherapistId)?.full_name ?? null,
      session_count: sessions.length,
      sessions: sessions.map((s) => ({
        session_no: s.session_no,
        done_at: s.done_at,
        notes: s.notes,
        therapist_name:
          dbState.profiles.find((p) => p.id === s.therapist_id)?.full_name ?? null,
      })),
      expires_at: link.expires_at,
    };
    return { data: report, error: null };
  }

  return { data: null, error: null };
}

export function createDemoQuery(table: string): DemoQueryBuilder {
  return new DemoQueryBuilder(table);
}

export function createDemoStorage() {
  return {
    from: (_bucket: string) => ({
      upload: async (filePath: string, file: File) => {
        const url = URL.createObjectURL(file);
        dbState.fileBlobs[filePath] = url;
        return { data: { path: filePath }, error: null };
      },
      createSignedUrl: async (filePath: string, _expiresIn: number) => {
        const url = dbState.fileBlobs[filePath] ?? null;
        return { data: url ? { signedUrl: url } : null, error: null };
      },
      remove: async (paths: string[]) => {
        for (const p of paths) {
          delete dbState.fileBlobs[p];
        }
        return { data: [], error: null };
      },
    }),
  };
}

export function createDemoFunctions() {
  return {
    invoke: async (fnName: string, options?: { body?: CreateStaffPayload }) => {
      if (fnName === 'admin-create-user' && options?.body) {
        const b = options.body;
        const created: Profile = {
          id: makeUuid(),
          full_name: b.full_name,
          role: b.role as StaffRole,
          phone: b.phone ?? null,
          is_active: true,
          created_at: new Date().toISOString(),
        };
        dbState.profiles = [...dbState.profiles, created];
        return { data: { profile: created }, error: null };
      }
      return { data: null, error: { message: 'Not supported in demo' } };
    },
  };
}
