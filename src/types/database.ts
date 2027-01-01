export const ALL_ROLES = [
  'owner',
  'admin',
  'reception',
  'therapist',
  'nurse',
  'secretary',
] as const;

export type StaffRole = (typeof ALL_ROLES)[number];

export const ALL_GENDERS = ['male', 'female'] as const;
export type Gender = (typeof ALL_GENDERS)[number];

export const ALL_DEPARTMENTS = ['physio', 'pediatric'] as const;
export type Department = (typeof ALL_DEPARTMENTS)[number];

export const ALL_APPOINTMENT_STATUSES = [
  'scheduled',
  'arrived',
  'completed',
  'no_show',
  'cancelled',
] as const;
export type AppointmentStatus = (typeof ALL_APPOINTMENT_STATUSES)[number];

export const ALL_PAYMENT_METHODS = ['cash', 'transfer', 'card'] as const;
export type PaymentMethod = (typeof ALL_PAYMENT_METHODS)[number];

export type NumericValue = string | number;

export type Profile = {
  id: string;
  full_name: string;
  role: StaffRole;
  phone: string | null;
  is_active: boolean;
  created_at: string;
};

export type ProfileUpdate = {
  full_name?: string;
  role?: StaffRole;
  phone?: string | null;
  is_active?: boolean;
};

export type TherapistSummary = {
  id: string;
  full_name: string;
  is_active: boolean;
};

export type Patient = {
  id: string;
  full_name: string;
  phone: string | null;
  date_of_birth: string | null;
  gender: Gender | null;
  department: Department | null;
  referring_doctor: string | null;
  notes: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
};

export type PatientInsert = {
  id?: string;
  full_name: string;
  phone?: string | null;
  date_of_birth?: string | null;
  gender?: Gender | null;
  department?: Department | null;
  referring_doctor?: string | null;
  notes?: string | null;
  is_active?: boolean;
  created_by?: string | null;
  created_at?: string;
};

export type PatientUpdate = {
  full_name?: string;
  phone?: string | null;
  date_of_birth?: string | null;
  gender?: Gender | null;
  department?: Department | null;
  referring_doctor?: string | null;
  notes?: string | null;
  is_active?: boolean;
};

export type Appointment = {
  id: string;
  patient_id: string;
  therapist_id: string;
  starts_at: string;
  duration_min: number;
  status: AppointmentStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
};

export type AppointmentInsert = {
  id?: string;
  patient_id: string;
  therapist_id: string;
  starts_at: string;
  duration_min?: number;
  status?: AppointmentStatus;
  notes?: string | null;
  created_by?: string | null;
  created_at?: string;
};

export type AppointmentUpdate = {
  patient_id?: string;
  therapist_id?: string;
  starts_at?: string;
  duration_min?: number;
  status?: AppointmentStatus;
  notes?: string | null;
};

export type SessionRecord = {
  id: string;
  patient_id: string;
  therapist_id: string;
  appointment_id: string | null;
  package_id: string | null;
  session_no: number;
  done_at: string;
  notes: string | null;
  notes_updated_by?: string | null;
  notes_updated_at?: string | null;
};

export type PatientSessionDetail = {
  id: string;
  patient_id: string;
  therapist_id: string;
  appointment_id: string | null;
  package_id: string | null;
  session_no: number;
  done_at: string;
  notes: string | null;
  notes_updated_by: string | null;
  notes_updated_at: string | null;
  therapist_name: string | null;
  notes_updated_by_name: string | null;
};

export type SessionInsert = {
  id?: string;
  patient_id: string;
  therapist_id: string;
  appointment_id?: string | null;
  package_id?: string | null;
  session_no: number;
  done_at?: string;
  notes?: string | null;
};

export type PackageRecord = {
  id: string;
  patient_id: string;
  title: string;
  total_sessions: number;
  price: NumericValue;
  started_at: string;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
};

export type PackageInsert = {
  id?: string;
  patient_id: string;
  title?: string;
  total_sessions: number;
  price: string;
  started_at?: string;
  is_active?: boolean;
  created_by?: string | null;
  created_at?: string;
};

export type PackageUpdate = {
  title?: string;
  total_sessions?: number;
  price?: string;
  started_at?: string;
  is_active?: boolean;
};

export type PaymentRecord = {
  id: string;
  patient_id: string;
  package_id: string | null;
  amount: NumericValue;
  method: PaymentMethod;
  paid_at: string;
  note: string | null;
  is_void: boolean;
  voided_by: string | null;
  void_reason: string | null;
  created_by: string | null;
  created_at: string;
};

export type PaymentInsert = {
  id?: string;
  patient_id: string;
  package_id?: string | null;
  amount: string;
  method: PaymentMethod;
  paid_at?: string;
  note?: string | null;
  created_by?: string | null;
};

export type PaymentUpdate = {
  note?: string | null;
  is_void?: boolean;
  void_reason?: string | null;
};

export type PatientSessionBalance = {
  patient_id: string;
  active_package_count: number;
  total_sessions: number;
  used_sessions: number;
  remaining_sessions: number;
};

export type PackageUsage = {
  package_id: string;
  used_sessions: number;
  remaining_sessions: number;
};

export type PatientPaidTotal = {
  paid_total: NumericValue;
  packages_total: NumericValue;
  unpaid_sessions_count: number;
};

export type MoneySummary = {
  today_revenue: NumericValue;
  month_revenue: NumericValue;
  outstanding_balance: NumericValue;
  unpaid_sessions_count: number;
};

export type PaymentCorrectionRecord = {
  id: string;
  payment_id: string;
  old_amount: NumericValue;
  new_amount: NumericValue;
  reason: string;
  corrected_by: string;
  corrected_at: string;
};

export type PatientFileRecord = {
  id: string;
  patient_id: string;
  session_id: string | null;
  uploaded_by: string | null;
  file_path: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  note: string | null;
  created_at: string;
};

export type PatientFileInsert = {
  id?: string;
  patient_id: string;
  session_id?: string | null;
  uploaded_by?: string | null;
  file_path: string;
  file_name: string;
  mime_type?: string | null;
  size_bytes?: number | null;
  note?: string | null;
};

export type ReportLinkRecord = {
  token: string;
  patient_id: string;
  created_by: string | null;
  expires_at: string;
  created_at: string;
};

export type ReportLinkInsert = {
  token?: string;
  patient_id: string;
  created_by?: string | null;
  expires_at?: string;
};

export type SharedReportSession = {
  session_no: number;
  done_at: string;
  notes: string | null;
  therapist_name: string | null;
};

export type SharedReportData = {
  patient_name: string;
  date_of_birth: string | null;
  phone: string | null;
  department: Department | null;
  referring_doctor: string | null;
  notes: string | null;
  therapist_name: string | null;
  session_count: number;
  sessions: SharedReportSession[];
  expires_at?: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: {
          id: string;
          full_name: string;
          role?: StaffRole;
          phone?: string | null;
          is_active?: boolean;
          created_at?: string;
        };
        Update: ProfileUpdate;
        Relationships: [];
      };
      patients: {
        Row: Patient;
        Insert: PatientInsert;
        Update: PatientUpdate;
        Relationships: [];
      };
      appointments: {
        Row: Appointment;
        Insert: AppointmentInsert;
        Update: AppointmentUpdate;
        Relationships: [
          {
            foreignKeyName: 'appointments_patient_id_fkey';
            columns: ['patient_id'];
            isOneToOne: false;
            referencedRelation: 'patients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_therapist_id_fkey';
            columns: ['therapist_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      sessions: {
        Row: SessionRecord;
        Insert: SessionInsert;
        Update: {
          notes?: string | null;
          package_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'sessions_patient_id_fkey';
            columns: ['patient_id'];
            isOneToOne: false;
            referencedRelation: 'patients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sessions_therapist_id_fkey';
            columns: ['therapist_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sessions_package_id_fkey';
            columns: ['package_id'];
            isOneToOne: false;
            referencedRelation: 'packages';
            referencedColumns: ['id'];
          },
        ];
      };
      packages: {
        Row: PackageRecord;
        Insert: PackageInsert;
        Update: PackageUpdate;
        Relationships: [
          {
            foreignKeyName: 'packages_patient_id_fkey';
            columns: ['patient_id'];
            isOneToOne: false;
            referencedRelation: 'patients';
            referencedColumns: ['id'];
          },
        ];
      };
      payments: {
        Row: PaymentRecord;
        Insert: PaymentInsert;
        Update: PaymentUpdate;
        Relationships: [
          {
            foreignKeyName: 'payments_patient_id_fkey';
            columns: ['patient_id'];
            isOneToOne: false;
            referencedRelation: 'patients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payments_package_id_fkey';
            columns: ['package_id'];
            isOneToOne: false;
            referencedRelation: 'packages';
            referencedColumns: ['id'];
          },
        ];
      };
      payment_corrections: {
        Row: PaymentCorrectionRecord;
        Insert: {
          payment_id: string;
          old_amount: string;
          new_amount: string;
          reason: string;
          corrected_by: string;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
      patient_files: {
        Row: PatientFileRecord;
        Insert: PatientFileInsert;
        Update: {
          note?: string | null;
        };
        Relationships: [];
      };
      report_links: {
        Row: ReportLinkRecord;
        Insert: ReportLinkInsert;
        Update: Record<string, never>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      current_role: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      list_therapists: {
        Args: Record<string, never>;
        Returns: TherapistSummary[];
      };
      get_patient_session_balances: {
        Args: { p_patient_ids?: string[] | null };
        Returns: PatientSessionBalance[];
      };
      get_patient_package_usage: {
        Args: { p_patient_id: string };
        Returns: PackageUsage[];
      };
      get_patient_paid_total: {
        Args: { p_patient_id: string };
        Returns: PatientPaidTotal[];
      };
      get_money_summary: {
        Args: Record<string, never>;
        Returns: MoneySummary[];
      };
      correct_payment_amount: {
        Args: {
          payment_id: string;
          new_amount: string;
          reason: string;
        };
        Returns: PaymentRecord;
      };
      get_shared_report: {
        Args: { p_token: string };
        Returns: SharedReportData;
      };
      undo_appointment_completion: {
        Args: {
          p_appointment_id: string;
          p_new_status: 'scheduled' | 'cancelled';
        };
        Returns: Appointment;
      };
      list_patient_sessions: {
        Args: { p_patient_id: string };
        Returns: PatientSessionDetail[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export interface CreateStaffPayload {
  email: string;
  password: string;
  full_name: string;
  role: StaffRole;
  phone?: string;
}

export interface CreateStaffSuccessResponse {
  profile: Profile;
}

export interface CreateStaffErrorResponse {
  code: string;
  message: string;
}
