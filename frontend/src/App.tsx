import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ConfirmProvider, LoadingBlock } from '@/ui';
import { AppShell, BrandMark } from '@/shell/AppShell';
import { AuthPage } from '@/pages/AuthPage';

const named = <K extends string>(loader: () => Promise<Record<K, React.ComponentType<any>>>, key: K) =>
  lazy(() => loader().then((m) => ({ default: m[key] })));

const StudioPage = named(() => import('@/pages/StudioPage'), 'StudioPage');
const WidgetCenterPage = named(() => import('@/pages/WidgetCenterPage'), 'WidgetCenterPage');
const SchemaSyncPage = named(() => import('@/pages/SchemaSyncPage'), 'SchemaSyncPage');
const SettingsPage = named(() => import('@/pages/SettingsPage'), 'SettingsPage');
const DockerPage = named(() => import('@/pages/DockerPage'), 'DockerPage');
const ProxmoxPage = named(() => import('@/pages/ProxmoxPage'), 'ProxmoxPage');
const YamlEditorPage = named(() => import('@/pages/YamlEditorPage'), 'YamlEditorPage');
const BackupsPage = named(() => import('@/pages/BackupsPage'), 'BackupsPage');

function Boot() {
  return (
    <div className="min-h-screen grid place-items-center">
      <div className="flex flex-col items-center gap-4">
        <BrandMark size={36} />
        <LoadingBlock label="正在连接 Homepage Admin…" className="py-0" />
      </div>
    </div>
  );
}

function AppRoutes() {
  const { auth, loading } = useAuth();

  if (loading) return <Boot />;

  if (!auth?.configured) {
    return (
      <Routes>
        <Route path="/setup" element={<AuthPage mode="setup" />} />
        <Route path="*" element={<Navigate to="/setup" replace />} />
      </Routes>
    );
  }

  if (!auth.authenticated) {
    return (
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  const page = (el: React.ReactNode) => <Suspense fallback={<LoadingBlock />}>{el}</Suspense>;

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Navigate to="/compose" replace />} />
        <Route path="/compose" element={page(<StudioPage />)} />
        <Route path="/compose/tabs" element={<Navigate to="/compose" replace />} />
        <Route path="/services" element={page(<StudioPage />)} />
        <Route path="/bookmarks" element={page(<StudioPage />)} />
        <Route path="/widgets" element={<Navigate to="/compose" replace />} />
        <Route path="/widget-center" element={page(<WidgetCenterPage />)} />
        <Route path="/widget-schema" element={page(<SchemaSyncPage />)} />
        <Route path="/settings" element={page(<SettingsPage />)} />
        <Route path="/docker" element={page(<DockerPage />)} />
        <Route path="/docker/hosts" element={page(<DockerPage />)} />
        <Route path="/proxmox" element={page(<ProxmoxPage />)} />
        <Route path="/proxmox/nodes" element={page(<ProxmoxPage />)} />
        <Route path="/yaml" element={page(<YamlEditorPage />)} />
        <Route path="/yaml/:filename" element={page(<YamlEditorPage />)} />
        <Route path="/backups" element={page(<BackupsPage />)} />
        <Route path="*" element={<Navigate to="/compose" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <ConfirmProvider>
          <AuthProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </AuthProvider>
        </ConfirmProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
