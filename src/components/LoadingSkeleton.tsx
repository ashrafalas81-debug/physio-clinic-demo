interface LoadingSkeletonProps {
  rows?: number;
}

export function LoadingSkeleton({ rows = 3 }: LoadingSkeletonProps) {
  return (
    <div
      role="status"
      aria-label="جاري التحميل"
      className="space-y-3 rounded-xl border border-border bg-surface p-5"
    >
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="animate-pulse space-y-2 py-1">
          <div className="h-3.5 w-1/3 rounded bg-border/70" />
          <div className="h-3 w-2/3 rounded bg-paper" />
        </div>
      ))}
    </div>
  );
}
