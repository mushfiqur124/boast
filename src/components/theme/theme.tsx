import { lazy, Suspense } from 'react';
import { isThemeId, useActiveTheme, useApplyTheme, DEFAULT_THEME } from './themeConfig';

const PartyBackground = lazy(() => import('./PartyBackground'));

/**
 * The animated backdrop for the active theme, if it has one. Drop it into a page, or into
 * a full-screen overlay (it paints behind that overlay's content).
 */
export function ThemeBackdrop() {
  const theme = useActiveTheme();
  if (theme !== 'party') return null;
  return (
    <Suspense fallback={null}>
      <PartyBackground />
    </Suspense>
  );
}

/** Apply a competition's theme and render its backdrop. */
export function CompetitionTheme({ theme }: { theme: string | null | undefined }) {
  useApplyTheme(isThemeId(theme) ? theme : DEFAULT_THEME);
  return <ThemeBackdrop />;
}
