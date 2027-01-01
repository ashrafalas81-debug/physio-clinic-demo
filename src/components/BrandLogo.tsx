import { useState } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

const IMAGE_HEIGHT_CLASS: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-8 w-auto max-w-[120px]',
  md: 'h-12 w-auto max-w-[160px]',
  lg: 'h-16 w-auto max-w-[200px]',
};

const WORDMARK_SIZE_CLASS: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'text-lg',
  md: 'text-2xl',
  lg: 'text-3xl',
};

/**
 * Renders /logo.png (un-stretched, un-recoloured) when public/logo.png exists,
 * falling back cleanly to the Arabic wordmark "الأهرام" in the accent colour.
 */
export function BrandLogo({ size = 'md' }: BrandLogoProps) {
  const [imageFailed, setImageFailed] = useState(false);

  if (__HAS_PUBLIC_LOGO__ && !imageFailed) {
    return (
      <img
        src={`${import.meta.env.BASE_URL}logo.png`}
        alt="مركز الأهرام للعلاج الطبيعي والتأهيل"
        onError={() => setImageFailed(true)}
        className={`${IMAGE_HEIGHT_CLASS[size]} shrink-0 object-contain`}
      />
    );
  }

  return (
    <span
      className={`${WORDMARK_SIZE_CLASS[size]} inline-block shrink-0 font-bold tracking-tight text-accent`}
    >
      الأهرام
    </span>
  );
}
