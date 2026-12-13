// Set at build time in vite.config.ts: short commit + build date.
export const APP_VERSION: string =
  (import.meta.env.VITE_APP_VERSION as string | undefined) ?? 'dev';
