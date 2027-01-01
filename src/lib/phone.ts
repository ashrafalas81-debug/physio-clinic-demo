export type WhatsAppNumberResult =
  | { ok: true; international: string }
  | { ok: false; error: string };

export type WhatsAppUrlResult =
  | { ok: true; url: string }
  | { ok: false; error: string };

const INVALID_PHONE_ERROR =
  'رقم الهاتف غير صالح لفتح واتساب. يجب أن يتكون الرقم الدولي من 10 إلى 13 رقماً.';

/**
 * Converts an Egyptian or international phone number into wa.me international digits:
 * - Normalizes Arabic-Indic digits (٠-٩)
 * - Strips spaces, dashes, and parentheses
 * - If starting with '+', strips '+' and keeps digits as-is
 * - If starting with '00', strips '00' and keeps digits as-is
 * - If starting with '0', drops leading '0' and prefixes '20'
 * - If starting with '20', keeps as-is
 * - Refuses anything containing non-digits or outside 10-13 digits with a clear Arabic error
 */
export function formatEgyptianWhatsAppNumber(
  rawPhone: string | null | undefined,
): WhatsAppNumberResult {
  if (!rawPhone || !rawPhone.trim()) {
    return {
      ok: false,
      error: 'لا يوجد رقم هاتف مسجّل لهذا المريض.',
    };
  }

  const normalizedDigits = rawPhone
    .trim()
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));

  // Strip spaces, dashes, dots, and parentheses
  const compact = normalizedDigits.replace(/[\s\-().]/g, '');

  let candidate: string;
  if (compact.startsWith('+')) {
    candidate = compact.slice(1);
  } else if (compact.startsWith('00')) {
    candidate = compact.slice(2);
  } else if (compact.startsWith('0')) {
    candidate = `20${compact.slice(1)}`;
  } else {
    candidate = compact;
  }

  if (!/^\d{10,13}$/.test(candidate)) {
    return { ok: false, error: INVALID_PHONE_ERROR };
  }

  return { ok: true, international: candidate };
}

export function buildWhatsAppUrl(
  rawPhone: string | null | undefined,
): string | null {
  const result = formatEgyptianWhatsAppNumber(rawPhone);
  return result.ok ? `https://wa.me/${result.international}` : null;
}

export function buildWhatsAppChatUrl(
  rawPhone: string | null | undefined,
  message: string,
): WhatsAppUrlResult {
  const formatted = formatEgyptianWhatsAppNumber(rawPhone);
  if (!formatted.ok) {
    return formatted;
  }

  const encoded = encodeURIComponent(message.trim());
  return {
    ok: true,
    url: `https://wa.me/${formatted.international}?text=${encoded}`,
  };
}

export function buildPatientGreetingMessage(patientName: string): string {
  return `مرحباً ${patientName}، معك مركز الأهرام للعلاج الطبيعي والتأهيل.`;
}

export function buildAppointmentReminderMessage(
  patientName: string,
  dateTimeLabel: string,
): string {
  return `مرحباً ${patientName}، تذكير بموعد جلستك في مركز الأهرام للعلاج الطبيعي والتأهيل يوم ${dateTimeLabel}.`;
}

export function buildReportShareMessage(
  patientName: string,
  reportUrl: string,
): string {
  return `مرحباً ${patientName}، يمكنك الاطلاع على تقريرك من مركز الأهرام للعلاج الطبيعي والتأهيل عبر الرابط التالي:\n${reportUrl}`;
}
