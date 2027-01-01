interface StatusBadgeProps {
  isActive: boolean;
}

export function StatusBadge({ isActive }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium ${
        isActive
          ? 'border-success-border bg-success-soft text-success'
          : 'border-danger-border bg-danger-soft text-danger'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          isActive ? 'bg-success' : 'bg-danger'
        }`}
        aria-hidden="true"
      />
      {isActive ? 'نشط' : 'موقوف'}
    </span>
  );
}
