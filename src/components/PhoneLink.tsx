import { buildWhatsAppUrl } from '../lib/phone';

interface PhoneLinkProps {
  phone: string | null | undefined;
}

export function PhoneLink({ phone }: PhoneLinkProps) {
  if (!phone || !phone.trim()) {
    return <span className="text-muted">—</span>;
  }

  const waUrl = buildWhatsAppUrl(phone);

  if (!waUrl) {
    return (
      <span dir="ltr" className="inline-block text-ink">
        {phone}
      </span>
    );
  }

  return (
    <a
      href={waUrl}
      target="_blank"
      rel="noopener noreferrer"
      dir="ltr"
      title="فتح محادثة واتساب"
      className="inline-flex items-center gap-1.5 font-medium text-accent underline decoration-accent/35 underline-offset-4 transition-colors hover:text-accent-hover hover:decoration-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <span>{phone}</span>
    </a>
  );
}
