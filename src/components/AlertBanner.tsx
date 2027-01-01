interface AlertBannerProps {
  variant: 'error' | 'success' | 'warning';
  message: string;
}

const VARIANT_CLASSES: Record<'error' | 'success' | 'warning', string> = {
  error: 'border-danger-border bg-danger-soft text-danger',
  success: 'border-success-border bg-success-soft text-success',
  warning: 'border-warning-border bg-warning-soft text-warning',
};

export function AlertBanner({ variant, message }: AlertBannerProps) {
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`rounded-lg border px-4 py-3 text-sm ${VARIANT_CLASSES[variant]}`}
    >
      {message}
    </div>
  );
}
