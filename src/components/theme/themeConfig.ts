// Per-competition themes. The competition's `theme` column picks one; pages that show a
// competition (host, view-only, players' phones) apply it to <html data-theme>.
import { useEffect, useSyncExternalStore } from 'react';

export const THEMES = [
  { id: 'classic', name: 'Classic', description: 'Clean and quiet. Light, flat, one accent colour.' },
  { id: 'party', name: 'Party', description: 'Game-show purple with moving shapes. Loud, bold, built for trivia night.' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

/** The theme used when a competition hasn't picked one, and on pages outside a competition. */
export const DEFAULT_THEME: ThemeId = 'party';

export const isThemeId = (v: unknown): v is ThemeId => THEMES.some(t => t.id === v);

const FONT_ID = 'boast-party-font';
const THEME_COLOR: Record<ThemeId, string> = { classic: '#fcfcfc', party: '#281058' };

function ensurePartyFont() {
  if (document.getElementById(FONT_ID)) return;
  const link = document.createElement('link');
  link.id = FONT_ID;
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@500..900&display=swap';
  document.head.appendChild(link);
}

/** Apply a theme to the document while the calling page is mounted. */
export function useApplyTheme(theme: ThemeId | null | undefined) {
  useEffect(() => {
    const id = theme ?? DEFAULT_THEME;
    const root = document.documentElement;
    if (id === 'party') ensurePartyFont();
    root.dataset.theme = id;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[id]);
    return () => {
      delete root.dataset.theme;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR.classic);
    };
  }, [theme]);
}

function subscribe(cb: () => void) {
  const obs = new MutationObserver(cb);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => obs.disconnect();
}
const snapshot = () => (isThemeId(document.documentElement.dataset.theme) ? document.documentElement.dataset.theme : DEFAULT_THEME);

/** The theme currently applied to the document. */
export function useActiveTheme(): ThemeId {
  return useSyncExternalStore(subscribe, snapshot, () => DEFAULT_THEME);
}

/** Bumps the Party backdrop (shapes swell for a beat). Call it on big moments, like a reveal. */
export function pulsePartyBackground() {
  window.dispatchEvent(new Event('boast:party-pulse'));
}
