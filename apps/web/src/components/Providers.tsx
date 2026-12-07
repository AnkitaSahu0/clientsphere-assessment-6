'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  apiFetch,
  AuthUser,
  getStoredSession,
  setStoredSession,
} from '@/lib/api';

interface AuthContextValue {
  user: AuthUser | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    organizationName?: string;
    role: 'sales_rep' | 'sales_manager' | 'marketing_user' | 'support_user';
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = getStoredSession();
    if (stored?.user) {
      setUser(stored.user);
    }
    setReady(true);
  }, []);

  const login = async (email: string, password: string) => {
    const res = await apiFetch<{
      data: { user: AuthUser; accessToken: string; refreshToken: string };
    }>('/auth/login', {
      method: 'POST',
      auth: false,
      body: JSON.stringify({ email, password }),
    });
    setStoredSession(res.data);
    setUser(res.data.user);
    queryClient.clear();
    return res.data.user;
  };

  const register = async (payload: {
    fullName: string;
    email: string;
    password: string;
    organizationName?: string;
    role: 'sales_rep' | 'sales_manager' | 'marketing_user' | 'support_user';
  }) => {
    const res = await apiFetch<{
      data: { user: AuthUser; accessToken: string; refreshToken: string };
    }>('/auth/register', {
      method: 'POST',
      auth: false,
      body: JSON.stringify(payload),
    });
    setStoredSession(res.data);
    setUser(res.data.user);
    queryClient.clear();
    return res.data.user;
  };

  const logout = async () => {
    const session = getStoredSession();
    if (session?.refreshToken) {
      await apiFetch('/auth/logout', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      }).catch(() => {});
    }
    setStoredSession(null);
    setUser(null);
    queryClient.clear();
  };

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={{ user, ready, login, register, logout }}>
        {children}
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside Providers');
  return ctx;
}
