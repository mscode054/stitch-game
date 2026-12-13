import React, { useEffect, useRef } from 'react';
import { featureFlags } from '../config/featureFlags';

interface AdSlotProps {
  placement: 'footer' | 'results';
  className?: string;
}

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

let adsenseScriptInjected = false;

function injectAdSenseScript(clientId: string): void {
  if (adsenseScriptInjected || typeof document === 'undefined') return;
  if (document.querySelector('script[data-stitch-adsense="true"]')) {
    adsenseScriptInjected = true;
    return;
  }

  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.setAttribute('data-stitch-adsense', 'true');
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
  document.head.appendChild(script);
  adsenseScriptInjected = true;
}

/**
 * Flag-driven Google AdSense container.
 * Renders nothing and loads zero scripts unless VITE_ENABLE_ADS=true and IDs are configured.
 */
export const AdSlot: React.FC<AdSlotProps> = ({
  placement,
  className = '',
}) => {
  const pushedRef = useRef(false);

  const slotId =
    placement === 'results'
      ? featureFlags.adsenseSlotResults
      : featureFlags.adsenseSlotFooter;

  const isEnabled =
    featureFlags.enableAds &&
    featureFlags.adsenseClientId.length > 0 &&
    slotId.length > 0;

  useEffect(() => {
    if (!isEnabled || pushedRef.current) return;
    injectAdSenseScript(featureFlags.adsenseClientId);
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
      pushedRef.current = true;
    } catch {
      // Ignore ad-blocker / local dev errors cleanly
    }
  }, [isEnabled]);

  if (!isEnabled) return null;

  return (
    <div
      className={`w-full overflow-hidden rounded-xl border border-border bg-surface-secondary/40 px-2 py-1.5 text-center ${className}`}
      aria-label="Advertisement"
    >
      <ins
        className="adsbygoogle block w-full min-h-[60px]"
        data-ad-client={featureFlags.adsenseClientId}
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
};
