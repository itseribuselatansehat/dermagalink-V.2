import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiFetch, setAuthToken } from '../lib/api';
import type { UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  needsAdminSetup: boolean;
  supabaseMode: boolean;
  envAdminEmail: string | null;
  loadingStatus: boolean;
  authModalOpen: boolean;
  authModalTab: 'login' | 'register' | 'setup';
  openAuthModal: (tab?: 'login' | 'register' | 'setup') => void;
  closeAuthModal: () => void;
  refreshAuthStatus: () => Promise<void>;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (input: { full_name: string; email: string; unit: string; password: string }) => Promise<UserProfile>;
  setupAdmin: (input: { full_name: string; email: string; password: string }) => Promise<UserProfile>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [supabaseMode, setSupabaseMode] = useState(false);
  const [envAdminEmail, setEnvAdminEmail] = useState<string | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register' | 'setup'>('login');

  const refreshAuthStatus = useCallback(async () => {
    try {
      const data = await apiFetch<{
        needsAdminSetup?: boolean;
        supabaseMode?: boolean;
        envAdminEmail?: string | null;
      }>('/api/auth/status');
      if (typeof data?.needsAdminSetup === 'boolean') setNeedsAdminSetup(data.needsAdminSetup);
      if (typeof data?.supabaseMode === 'boolean') setSupabaseMode(data.supabaseMode);
      if (data && 'envAdminEmail' in data) setEnvAdminEmail(data.envAdminEmail ?? null);
    } catch {
      // keep defaults on transient error
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  const openAuthModal = useCallback(
    (tab?: 'login' | 'register' | 'setup') => {
      if (tab) {
        setAuthModalTab(tab);
      } else {
        setAuthModalTab(needsAdminSetup ? 'setup' : 'login');
      }
      setAuthModalOpen(true);
    },
    [needsAdminSetup],
  );

  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(res.token);
    setUser(res.user);
    setAuthModalOpen(false);
    return res.user;
  }, []);

  const register = useCallback(
    async (input: { full_name: string; email: string; unit: string; password: string }) => {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      setAuthToken(res.token);
      setUser(res.user);
      setAuthModalOpen(false);
      return res.user;
    },
    [],
  );

  const setupAdmin = useCallback(
    async (input: { full_name: string; email: string; password: string }) => {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      setAuthToken(res.token);
      setUser(res.user);
      setNeedsAdminSetup(false);
      setAuthModalOpen(false);
      return res.user;
    },
    [],
  );

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
  }, []);

  const isAdmin = Boolean(user && (user.role === 'admin' || user.role === 'super_admin'));
  const isSuperAdmin = Boolean(user && user.role === 'super_admin');

  return (
    <AuthContext.Provider
      value={{
        user,
        isAdmin,
        isSuperAdmin,
        needsAdminSetup,
        supabaseMode,
        envAdminEmail,
        loadingStatus,
        authModalOpen,
        authModalTab,
        openAuthModal,
        closeAuthModal,
        refreshAuthStatus,
        login,
        register,
        setupAdmin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
