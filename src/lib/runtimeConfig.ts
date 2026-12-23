/**
 * Explicit runtime feature flags for frontend builds.
 * Set VITE_DEMO_MODE=false in production builds to disable local mock fallbacks.
 */
const rawDemoMode = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_DEMO_MODE;

export const DEMO_MODE_ENABLED: boolean =
  rawDemoMode === undefined ? true : rawDemoMode.toLowerCase() !== 'false';
