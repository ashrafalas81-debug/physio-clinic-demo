export function mapAuthErrorToArabic(message: string | undefined): string {
  if (!message) {
    return 'حدث خطأ أثناء تسجيل الدخول. يرجى المحاولة مرة أخرى.';
  }

  const lower = message.toLowerCase();

  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_credentials')
  ) {
    return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  }

  if (lower.includes('email not confirmed')) {
    return 'الحساب غير مفعّل بعد. يرجى التواصل مع إدارة العيادة.';
  }

  if (lower.includes('too many requests') || lower.includes('rate limit')) {
    return 'تم تجاوز عدد محاولات الدخول المسموح بها. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.';
  }

  if (lower.includes('network') || lower.includes('fetch')) {
    return 'تعذّر الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت.';
  }

  return 'تعذّر تسجيل الدخول. يرجى التحقق من البيانات والمحاولة مرة أخرى.';
}

export function mapEdgeFunctionErrorToArabic(code: string | undefined): string {
  switch (code) {
    case 'UNAUTHORIZED':
      return 'انتهت جلسة العمل. يرجى تسجيل الدخول مرة أخرى.';
    case 'FORBIDDEN':
      return 'ليس لديك صلاحية لإضافة موظفين جدد.';
    case 'FORBIDDEN_ROLE':
      return 'لا يملك مدير النظام صلاحية إنشاء حساب بدور المالك.';
    case 'INVALID_EMAIL':
      return 'يرجى إدخال بريد إلكتروني صحيح.';
    case 'WEAK_PASSWORD':
      return 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.';
    case 'INVALID_FULL_NAME':
      return 'يرجى إدخال الاسم الكامل للموظف.';
    case 'INVALID_ROLE':
      return 'الدور الوظيفي المختار غير صالح.';
    case 'EMAIL_ALREADY_EXISTS':
      return 'يوجد حساب مسجّل مسبقاً بهذا البريد الإلكتروني.';
    case 'PROFILE_INSERT_FAILED':
      return 'تعذّر حفظ بيانات ملف الموظف. يرجى المحاولة مرة أخرى.';
    default:
      return 'حدث خطأ أثناء إنشاء حساب الموظف. يرجى المحاولة مرة أخرى.';
  }
}

export function mapProfileUpdateErrorToArabic(message: string | undefined): string {
  if (!message) {
    return 'تعذّر حفظ التعديلات. يرجى المحاولة مرة أخرى.';
  }

  const lower = message.toLowerCase();

  if (lower.includes('own role')) {
    return 'لا يمكنك تغيير دورك الوظيفي.';
  }
  if (lower.includes('own account')) {
    return 'لا يمكنك إيقاف حسابك الشخصي.';
  }
  if (lower.includes('owner')) {
    return 'لا يملك مدير النظام صلاحية تعديل حساب المالك أو منح دور المالك.';
  }
  if (lower.includes('row-level security') || lower.includes('permission')) {
    return 'ليس لديك صلاحية لتنفيذ هذا التعديل.';
  }

  return 'تعذّر حفظ التعديلات. يرجى المحاولة مرة أخرى.';
}

export function mapClinicalErrorToArabic(
  error: { code?: string; message?: string } | null | undefined,
  fallback = 'حدث خطأ أثناء تنفيذ العملية. يرجى المحاولة مرة أخرى.',
): string {
  if (!error) return fallback;

  const code = error.code ?? '';
  const lower = (error.message ?? '').toLowerCase();

  // Postgres exclusion constraint violation (appointments_no_overlap)
  if (code === '23P01' || lower.includes('appointments_no_overlap')) {
    return 'يوجد تعارض في المواعيد لهذا الأخصائي في نفس الوقت. يرجى اختيار وقت آخر.';
  }

  if (code === '23505') {
    return 'هذا السجل موجود مسبقاً.';
  }

  if (code === '23503') {
    return 'تعذّر العثور على البيانات المرتبطة بهذا السجل.';
  }

  if (lower.includes('only owner or admin can correct')) {
    return 'تعديل مبلغ الدفعة مسموح للمالك ومدير النظام فقط.';
  }

  if (lower.includes('correction reason')) {
    return 'يرجى كتابة سبب تعديل المبلغ.';
  }

  if (lower.includes('new amount must differ')) {
    return 'المبلغ الجديد مطابق للمبلغ الحالي.';
  }

  if (lower.includes('report link is invalid or expired')) {
    return 'رابط التقرير غير صالح أو انتهت صلاحيته.';
  }

  if (
    lower.includes('undo appointment completion') ||
    lower.includes('undo_appointment_completion')
  ) {
    return 'التراجع عن إتمام الموعد مسموح للمالك ومدير النظام فقط عبر زر «تراجع عن الإتمام».';
  }

  if (lower.includes('edit session notes')) {
    return 'تعديل ملاحظات الجلسة مسموح للأخصائي المسؤول عن الجلسة أو المالك ومدير النظام فقط.';
  }

  if (lower.includes('only owner or admin can void')) {
    return 'إلغاء المدفوعات مسموح للمالك ومدير النظام فقط.';
  }

  if (lower.includes('void reason')) {
    return 'يرجى كتابة سبب إلغاء الدفعة.';
  }

  if (lower.includes('voided payments cannot be modified')) {
    return 'لا يمكن تعديل دفعة ملغاة.';
  }

  if (
    code === '42501' ||
    lower.includes('row-level security') ||
    lower.includes('permission') ||
    lower.includes('only change appointment status') ||
    lower.includes('only owner or admin')
  ) {
    return 'ليس لديك صلاحية لتنفيذ هذا الإجراء.';
  }

  if (lower.includes('network') || lower.includes('fetch')) {
    return 'تعذّر الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت.';
  }

  return fallback;
}
