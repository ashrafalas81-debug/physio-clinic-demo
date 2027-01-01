import { formatRemainingSessionsArabic } from '../components/PackageBalanceBadge';
import { supabase } from './supabase';

export interface CompletionFeedback {
  message: string;
  chargedToPackage: boolean;
  remainingSessions: number;
}

/**
 * Checks the session created by the DB trigger for a completed appointment
 * and returns a clear Arabic message with the updated SQL remaining count.
 */
export async function getAppointmentCompletionFeedback(
  appointmentId: string,
  patientId: string,
): Promise<CompletionFeedback> {
  const [sessionRes, balanceRes] = await Promise.all([
    supabase
      .from('sessions')
      .select('package_id')
      .eq('appointment_id', appointmentId)
      .maybeSingle(),
    supabase.rpc('get_patient_session_balances', {
      p_patient_ids: [patientId],
    }),
  ]);

  const chargedToPackage = Boolean(sessionRes.data?.package_id);
  const remainingSessions = balanceRes.data?.[0]?.remaining_sessions ?? 0;

  if (chargedToPackage) {
    const remainingText =
      remainingSessions === 0
        ? 'الباقة مخلّصة الآن (المتبقي 0)'
        : `المتبقي في الباقة: ${formatRemainingSessionsArabic(remainingSessions)}`;
    return {
      message: `تم تسجيل الموعد كمكتمل وخصم الجلسة من الباقة. ${remainingText}.`,
      chargedToPackage: true,
      remainingSessions,
    };
  }

  return {
    message:
      'تم تسجيل الموعد كمكتمل كجلسة غير مدفوعة (لا توجد باقة نشطة برصيد متبقٍ).',
    chargedToPackage: false,
    remainingSessions,
  };
}
