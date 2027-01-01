import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { formatCairoDateTime } from '../lib/cairoTime';
import { mapClinicalErrorToArabic } from '../lib/errors';
import { canManagePatientsAndAppointments } from '../lib/roles';
import { supabase } from '../lib/supabase';
import type { PatientFileRecord, StaffRole } from '../types/database';

const PATIENT_FILES_BUCKET = 'patient-files';
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

interface PatientFilesTabProps {
  patientId: string;
  callerId: string;
  callerRole: StaffRole;
}

function formatFileSize(bytes: number | null): string {
  if (bytes === null || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} بايت`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} ك.ب`;
  return `${(kb / 1024).toFixed(2)} م.ب`;
}

function isImageMime(mime: string | null): boolean {
  return Boolean(mime && mime.startsWith('image/'));
}

export function PatientFilesTab({
  patientId,
  callerId,
  callerRole,
}: PatientFilesTabProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [files, setFiles] = useState<PatientFileRecord[]>([]);
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyFileId, setBusyFileId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const canDelete = canManagePatientsAndAppointments(callerRole);

  const loadFiles = useCallback(async (): Promise<void> => {
    setLoading(true);
    setErrorMessage(null);

    const { data, error } = await supabase
      .from('patient_files')
      .select('*')
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMessage(
        mapClinicalErrorToArabic(error, 'تعذّر تحميل ملفات المريض.'),
      );
      setLoading(false);
      return;
    }

    const loaded = data ?? [];
    setFiles(loaded);

    // Fetch short-lived signed URLs for image thumbnails
    const imageFiles = loaded.filter((f) => isImageMime(f.mime_type));
    if (imageFiles.length > 0) {
      const signedEntries = await Promise.all(
        imageFiles.map(async (f) => {
          const { data: signed } = await supabase.storage
            .from(PATIENT_FILES_BUCKET)
            .createSignedUrl(f.file_path, 300);
          return [f.id, signed?.signedUrl ?? ''] as const;
        }),
      );
      const nextMap: Record<string, string> = {};
      for (const [id, url] of signedEntries) {
        if (url) nextMap[id] = url;
      }
      setThumbnailUrls(nextMap);
    } else {
      setThumbnailUrls({});
    }

    setLoading(false);
  }, [patientId]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  async function handleFileSelected(
    event: ChangeEvent<HTMLInputElement>,
  ): Promise<void> {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    if (!ALLOWED_MIME_TYPES.has(selected.type)) {
      setErrorMessage(
        'نوع الملف غير مدعوم. يُسمح فقط بصور JPG أو PNG أو WebP أو ملفات PDF.',
      );
      return;
    }

    if (selected.size > MAX_FILE_BYTES) {
      setErrorMessage('حجم الملف يتجاوز الحد الأقصى المسموح به (10 ميجابايت).');
      return;
    }

    const ext = MIME_TO_EXT[selected.type] ?? 'bin';
    const filePath = `${patientId}/${crypto.randomUUID()}.${ext}`;

    setUploading(true);
    try {
      const { error: uploadError } = await supabase.storage
        .from(PATIENT_FILES_BUCKET)
        .upload(filePath, selected, {
          contentType: selected.type,
          upsert: false,
        });

      if (uploadError) {
        setErrorMessage(
          mapClinicalErrorToArabic(uploadError, 'تعذّر رفع الملف. يرجى المحاولة مرة أخرى.'),
        );
        return;
      }

      const { error: insertError } = await supabase.from('patient_files').insert({
        patient_id: patientId,
        uploaded_by: callerId,
        file_path: filePath,
        file_name: selected.name,
        mime_type: selected.type,
        size_bytes: selected.size,
        note: note.trim().length > 0 ? note.trim() : null,
      });

      if (insertError) {
        await supabase.storage.from(PATIENT_FILES_BUCKET).remove([filePath]);
        setErrorMessage(
          mapClinicalErrorToArabic(insertError, 'تعذّر حفظ بيانات الملف.'),
        );
        return;
      }

      setNote('');
      setSuccessMessage('تم رفع الملف بنجاح.');
      await loadFiles();
    } finally {
      setUploading(false);
    }
  }

  async function handleOpenFile(file: PatientFileRecord): Promise<void> {
    setBusyFileId(file.id);
    setErrorMessage(null);

    const { data, error } = await supabase.storage
      .from(PATIENT_FILES_BUCKET)
      .createSignedUrl(file.file_path, 120);

    setBusyFileId(null);

    if (error || !data?.signedUrl) {
      setErrorMessage('تعذّر إنشاء رابط آمن لفتح الملف.');
      return;
    }

    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  async function handleDeleteFile(file: PatientFileRecord): Promise<void> {
    if (!canDelete) return;

    setBusyFileId(file.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    const { error: dbError } = await supabase
      .from('patient_files')
      .delete()
      .eq('id', file.id);

    if (dbError) {
      setBusyFileId(null);
      setErrorMessage(
        mapClinicalErrorToArabic(dbError, 'تعذّر حذف الملف.'),
      );
      return;
    }

    await supabase.storage.from(PATIENT_FILES_BUCKET).remove([file.file_path]);
    setBusyFileId(null);
    setFiles((prev) => prev.filter((item) => item.id !== file.id));
    setSuccessMessage('تم حذف الملف بنجاح.');
  }

  const imageFiles = files.filter((f) => isImageMime(f.mime_type));
  const pdfFiles = files.filter((f) => !isImageMime(f.mime_type));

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

      {/* Upload Box */}
      <div className="rounded-xl border border-border bg-surface p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-ink">رفع ملف أو صورة</h2>
          <p className="mt-1 text-xs text-muted">
            الصيغ المدعومة: JPG، PNG، WebP، PDF — الحد الأقصى 10 ميجابايت لكل ملف.
          </p>
        </div>

        <div>
          <label
            htmlFor="file-note"
            className="mb-1.5 block text-xs font-medium text-ink"
          >
            وصف أو ملاحظة عن الملف{' '}
            <span className="font-normal text-muted">(اختياري)</span>
          </label>
          <input
            id="file-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="مثال: أشعة رنين مغناطيسي على الركبة"
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div className="flex flex-wrap gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => void handleFileSelected(e)}
            className="hidden"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void handleFileSelected(e)}
            className="hidden"
          />

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {uploading ? 'جاري الرفع...' : 'اختيار ملف (صورة أو PDF)'}
          </button>

          <button
            type="button"
            disabled={uploading}
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-paper disabled:opacity-60"
          >
            التقاط صورة بالكاميرا
          </button>
        </div>
      </div>

      {/* Files Display */}
      {loading ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center">
          <p className="text-sm text-muted">جاري تحميل الملفات...</p>
        </div>
      ) : files.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center">
          <p className="text-sm text-muted">
            لا توجد ملفات أو أشعة مرفوعة لهذا المريض بعد.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {imageFiles.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-sm font-bold text-ink">الصور والأشعة</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {imageFiles.map((file) => {
                  const thumb = thumbnailUrls[file.id];
                  const isBusy = busyFileId === file.id;
                  return (
                    <article
                      key={file.id}
                      className="overflow-hidden rounded-xl border border-border bg-surface"
                    >
                      <button
                        type="button"
                        onClick={() => void handleOpenFile(file)}
                        disabled={isBusy}
                        className="block aspect-[4/3] w-full bg-paper text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={file.note || file.file_name}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="flex h-full items-center justify-center text-xs text-muted">
                            معاينة الصورة
                          </span>
                        )}
                      </button>

                      <div className="space-y-2 p-3.5">
                        <p className="truncate text-xs font-semibold text-ink">
                          {file.file_name}
                        </p>
                        {file.note && (
                          <p className="text-xs text-muted">{file.note}</p>
                        )}
                        <p className="text-[11px] text-muted">
                          {formatFileSize(file.size_bytes)} —{' '}
                          {formatCairoDateTime(file.created_at)}
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleOpenFile(file)}
                            className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-border bg-surface px-3 py-1 text-xs font-medium text-ink transition-colors hover:bg-paper disabled:opacity-50"
                          >
                            فتح
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDeleteFile(file)}
                              className="inline-flex min-h-[34px] items-center justify-center rounded-lg px-3 py-1 text-xs font-semibold text-danger transition-colors hover:bg-danger-soft disabled:opacity-50"
                            >
                              حذف
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {pdfFiles.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-sm font-bold text-ink">ملفات PDF</h3>
              <div className="space-y-2.5">
                {pdfFiles.map((file) => {
                  const isBusy = busyFileId === file.id;
                  return (
                    <div
                      key={file.id}
                      className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded border border-border bg-paper px-2 py-0.5 text-[11px] font-bold text-ink">
                            PDF
                          </span>
                          <p className="truncate text-sm font-semibold text-ink">
                            {file.file_name}
                          </p>
                        </div>
                        {file.note && (
                          <p className="text-xs text-ink/80">{file.note}</p>
                        )}
                        <p className="text-xs text-muted">
                          الحجم: {formatFileSize(file.size_bytes)} —{' '}
                          {formatCairoDateTime(file.created_at)}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleOpenFile(file)}
                          className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-paper disabled:opacity-50"
                        >
                          فتح
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteFile(file)}
                            className="inline-flex min-h-[36px] items-center justify-center rounded-lg px-3.5 py-1.5 text-xs font-semibold text-danger transition-colors hover:bg-danger-soft disabled:opacity-50"
                          >
                            حذف
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
