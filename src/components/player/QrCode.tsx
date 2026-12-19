import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * A QR code for a URL, drawn client-side (the qrcode library loads on first use).
 * Always dark-on-white with a quiet zone so phone cameras read it in either theme.
 */
export function QrCode({ value, size = 220, className, label }: { value: string; size?: number; className?: string; label?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSrc(null);
    setFailed(false);
    import('qrcode')
      .then(QR => QR.toDataURL(value, { errorCorrectionLevel: 'M', margin: 2, width: size * 2, color: { dark: '#111116', light: '#ffffff' } }))
      .then(url => !cancelled && setSrc(url))
      .catch(error => {
        console.error('Error drawing QR code:', error);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  return (
    <div
      className={cn('flex items-center justify-center overflow-hidden rounded-xl bg-[hsl(var(--paper))]', className)}
      style={{ width: size, height: size }}
    >
      {src ? (
        <img src={src} width={size} height={size} alt={label ?? 'QR code'} className="h-full w-full [image-rendering:pixelated]" />
      ) : failed ? (
        <p className="px-4 text-center text-xs text-[hsl(var(--surface-ink-2))]">QR code unavailable. Use the link instead.</p>
      ) : (
        <Loader2 className="h-6 w-6 animate-spin text-[hsl(var(--surface-ink-2))] motion-reduce:animate-none" />
      )}
    </div>
  );
}
