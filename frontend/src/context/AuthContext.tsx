import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, setApiCsrf, setOnUnauthorized } from '@/lib/api';
import type { AuthState } from '@/types';

interface AuthContextValue {
  auth: AuthState | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setAuth: (state: AuthState) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  auth: null,
  loading: true,
  refresh: async () => {},
  setAuth: () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [auth, setAuthState] = useState<AuthState | null>(null);
  const [loading, setLoading] = useState(true);

  const setAuth = useCallback((state: AuthState) => {
    setApiCsrf(state.csrf);
    setAuthState(state);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const data = await apiFetch<AuthState>('/auth/me');
      setAuth(data);
    } catch {
      setAuthState(null);
    } finally {
      setLoading(false);
    }
  }, [setAuth]);

  useEffect(() => {
    setOnUnauthorized(() => {
      setAuthState((prev) => (prev ? { ...prev, authenticated: false } : prev));
    });
    refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      const next = await apiFetch<AuthState>('/auth/logout', { method: 'POST' });
      setAuth(next);
    } catch {
      await refresh();
    }
  }, [refresh, setAuth]);

  return (
    <AuthContext.Provider value={{ auth, loading, refresh, setAuth, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
