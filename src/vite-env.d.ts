/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ENABLE_BACKEND_STATS?: string;
  readonly VITE_ENABLE_ADS?: string;
  readonly VITE_ADSENSE_CLIENT_ID?: string;
  readonly VITE_ADSENSE_SLOT_FOOTER?: string;
  readonly VITE_ADSENSE_SLOT_RESULTS?: string;
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_SITE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
