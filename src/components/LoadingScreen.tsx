export function LoadingScreen() {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-paper px-4"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-accent" />
        <p className="text-sm text-muted">جاري التحميل...</p>
      </div>
    </div>
  );
}
