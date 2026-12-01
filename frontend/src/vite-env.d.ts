/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_JARVIS_UPDATES?: string;
  // Jarvis: repo folder on this Mac, set by jarvis-update.sh for local builds.
  readonly VITE_JARVIS_REPO_DIR?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
