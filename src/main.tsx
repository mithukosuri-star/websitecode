import { StrictMode, lazy, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import App from './App.tsx';
import { isSupabaseConfigured, publicClient } from './lib/supabasePublic';

// The dashboard is a separate protected route tree, code-split so the public
// site bundle stays unchanged for regular visitors.
const AdminApp = lazy(() => import('./admin/AdminApp.tsx'));

/**
 * Temporary production diagnostic.
 *
 * The public sections fall back to bundled data whenever a live read fails,
 * which makes a silent network/auth failure look identical to a working page.
 * Log one line so the cause is visible in the browser console. Remove once the
 * live path is confirmed in production.
 */
function useContentDiagnostics() {
  useEffect(() => {
    if (!isSupabaseConfigured) {
      console.info('[content] Supabase env vars missing — rendering bundled data.');
      return;
    }
    void publicClient
      .from('events')
      .select('id', { count: 'exact', head: true })
      .then(({ count, error }) => {
        console.info(
          error
            ? `[content] Live read failed (${error.message}) — rendering bundled data.`
            : `[content] Live read OK — ${count ?? 0} events available.`
        );
      });
  }, []);
}

// eslint-disable-next-line react-refresh/only-export-components -- entry file, not a fast-refresh boundary
function Root() {
  useContentDiagnostics();
  return (
    <Routes>
      <Route
        path="/admin/*"
        element={
          <Suspense fallback={<div className="min-h-screen bg-ink" />}>
            <AdminApp />
          </Suspense>
        }
      />
      <Route path="*" element={<App />} />
    </Routes>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Root />
    </BrowserRouter>
  </StrictMode>,
);
