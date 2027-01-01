import { useState } from 'react';
import { buildWhatsAppChatUrl } from '../lib/phone';

interface WhatsAppButtonProps {
  phone: string | null | undefined;
  message: string;
  label?: string;
  onError?: (errorMessage: string) => void;
}

export function WhatsAppButton({
  phone,
  message,
  label = 'واتساب',
  onError,
}: WhatsAppButtonProps) {
  const [inlineError, setInlineError] = useState<string | null>(null);

  function handleClick(): void {
    setInlineError(null);
    const result = buildWhatsAppChatUrl(phone, message);
    if (!result.ok) {
      if (onError) {
        onError(result.error);
      } else {
        setInlineError(result.error);
      }
      return;
    }

    window.open(result.url, '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
      >
        {label}
      </button>
      {inlineError && (
        <span role="alert" className="text-[11px] text-danger">
          {inlineError}
        </span>
      )}
    </div>
  );
}
