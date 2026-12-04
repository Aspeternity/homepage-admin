import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { AppShell } from '@/components/AppShell';
import { AuthPage } from '@/pages/AuthPage';
import { StudioPage } from '@/pages/StudioPage';
import { TopWidgetsPage } from '@/pages/TopWidgetsPage';
import { WidgetCenterPage } from '@/pages/WidgetCenterPage';
import { SchemaSyncPage } from '@/pages/SchemaSyncPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { DockerPage } from '@/pages/DockerPage';
import { ProxmoxPage } from '@/pages/ProxmoxPage';
import { YamlEditorPage } from '@/pages/YamlEditorPage';
import { BackupsPage } from '@/pages/BackupsPage';
import { CompatibilityPage } from '@/pages/CompatibilityPage';
import { AuditLogPage } from '@/pages/AuditLogPage';

function AppRoutes() {
  const { auth, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="text-sm text-muted">正在加载 Homepage Admin…</div>
      </div>
    );
  }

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

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Navigate to="/compose" replace />} />
        <Route path="/compose" element={<StudioPage />} />
        <Route path="/compose/tabs" element={<StudioPage />} />
        <Route path="/services" element={<StudioPage />} />
        <Route path="/bookmarks" element={<StudioPage />} />
        <Route path="/widgets" element={<TopWidgetsPage />} />
        <Route path="/widget-center" element={<WidgetCenterPage />} />
        <Route path="/widget-schema" element={<SchemaSyncPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/docker" element={<DockerPage />} />
        <Route path="/docker/hosts" element={<DockerPage />} />
        <Route path="/proxmox" element={<ProxmoxPage />} />
        <Route path="/proxmox/nodes" element={<ProxmoxPage />} />
        <Route path="/yaml" element={<YamlEditorPage />} />
        <Route path="/yaml/:filename" element={<YamlEditorPage />} />
        <Route path="/backups" element={<BackupsPage />} />
        <Route path="/compatibility" element={<CompatibilityPage />} />
        <Route path="/homepage-compatibility" element={<CompatibilityPage />} />
        <Route path="/audit" element={<AuditLogPage />} />
        <Route path="*" element={<Navigate to="/compose" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
