import { CompetitionTheme } from '@/components/theme/theme';
import { DEFAULT_THEME } from '@/components/theme/themeConfig';
import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error(
      "404 Error: User attempted to access non-existent route:",
      location.pathname
    );
  }, [location.pathname]);

  return (
    <div className="relative min-h-screen flex items-center justify-center px-4">
      <CompetitionTheme theme={DEFAULT_THEME} />
      <div className="text-center">
        <p className="font-mono text-sm text-primary">404</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-3 text-muted-foreground">This page doesn't exist.</p>
        <a href="/" className="mt-8 inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium transition-colors hover:bg-accent">
          Back to home
        </a>
      </div>
    </div>
  );
};

export default NotFound;
