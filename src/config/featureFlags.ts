export interface FeatureFlags {
  enableBackendStats: boolean;
  enableAds: boolean;
  adsenseClientId: string;
  adsenseSlotFooter: string;
  adsenseSlotResults: string;
  apiBaseUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  siteUrl: string;
}

function parseBooleanFlag(
  raw: string | undefined,
  defaultValue: boolean
): boolean {
  if (raw === undefined || raw === '') return defaultValue;
  return raw.toLowerCase() === 'true';
}

function resolveSiteUrl(): string {
  const configured = (import.meta.env.VITE_SITE_URL ?? '').trim();
  if (configured) return configured.replace(/\/$/, '');
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://stitchgame.io';
}

export const featureFlags: FeatureFlags = {
  enableBackendStats: parseBooleanFlag(
    import.meta.env.VITE_ENABLE_BACKEND_STATS,
    true
  ),
  enableAds: parseBooleanFlag(import.meta.env.VITE_ENABLE_ADS, false),
  adsenseClientId: (import.meta.env.VITE_ADSENSE_CLIENT_ID ?? '').trim(),
  adsenseSlotFooter: (import.meta.env.VITE_ADSENSE_SLOT_FOOTER ?? '').trim(),
  adsenseSlotResults: (import.meta.env.VITE_ADSENSE_SLOT_RESULTS ?? '').trim(),
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/$/, ''),
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL ?? '')
    .trim()
    .replace(/\/$/, ''),
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim(),
  siteUrl: resolveSiteUrl(),
};
