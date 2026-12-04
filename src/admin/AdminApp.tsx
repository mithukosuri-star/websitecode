import { Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './lib/auth';
import { AdminLayout, ForbiddenPage } from './components/AdminLayout';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { EventsPage } from './pages/EventsPage';
import { RegistrationsPage } from './pages/RegistrationsPage';
import { MembersPage } from './pages/MembersPage';
import { ApplicationsPage } from './pages/ApplicationsPage';
import { MessagesPage } from './pages/MessagesPage';

function SessionGate() {
  const { state } = useAuth();

  if (state === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ink">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="size-5 animate-spin text-violet-soft" />
          <p className="font-mono-tech text-[10px] tracking-[0.22em] text-white/30 uppercase">
            Verifying access
          </p>
        </div>
      </div>
    );
  }

  if (state === 'forbidden') return <ForbiddenPage />;
  if (state !== 'admin') return <LoginPage />;

  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<OverviewPage />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="registrations" element={<RegistrationsPage />} />
        <Route path="members" element={<MembersPage />} />
        <Route path="applications" element={<ApplicationsPage />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  );
}

export default function AdminApp() {
  return (
    <AuthProvider>
      <SessionGate />
    </AuthProvider>
  );
}
