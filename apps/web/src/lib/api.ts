'use client';

function resolveApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    return '/api/v1';
  }
  if (
    typeof window === 'undefined' &&
    (process.env.VERCEL || process.env.NODE_ENV === 'production')
  ) {
    return '/api/v1';
  }
  return 'http://localhost:4000/api/v1';
}

const API_BASE = resolveApiBase();

export interface AuthUser {
  userId: string;
  organizationId: string;
  teamId: string | null;
  email: string;
  fullName: string;
  role: 'crm_admin' | 'sales_manager' | 'sales_rep' | 'marketing_user' | 'support_user';
}

interface StoredSession {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}

const SESSION_KEY = 'clientsphere.session';

export function getStoredSession(): StoredSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

export function setStoredSession(session: StoredSession | null): void {
  if (typeof window === 'undefined') return;
  if (!session) {
    window.localStorage.removeItem(SESSION_KEY);
  } else {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly requestId?: string,
    public readonly details?: unknown
  ) {
    super(message);
  }
}

let refreshPromise: Promise<StoredSession | null> | null = null;

async function refreshSession(): Promise<StoredSession | null> {
  const current = getStoredSession();
  if (!current?.refreshToken) return null;
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: current.refreshToken }),
    })
      .then(async (res) => {
        if (!res.ok) {
          setStoredSession(null);
          return null;
        }
        const json = await res.json();
        const next: StoredSession = json.data;
        setStoredSession(next);
        return next;
      })
      .catch(() => {
        setStoredSession(null);
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = true, headers, ...rest } = options;
  const session = auth ? getStoredSession() : null;

  const buildHeaders = (token?: string) => ({
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(headers ?? {}),
  });

  let res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: buildHeaders(session?.accessToken),
  });

  if (res.status === 401 && auth && session?.refreshToken) {
    const refreshed = await refreshSession();
    if (refreshed?.accessToken) {
      res = await fetch(`${API_BASE}${path}`, {
        ...rest,
        headers: buildHeaders(refreshed.accessToken),
      });
    }
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = json?.error ?? {};
    throw new ApiError(
      res.status,
      err.code ?? 'API_ERROR',
      err.message ?? `Request failed (${res.status})`,
      err.requestId,
      err.details
    );
  }

  return json as T;
}

export function getApiBaseUrl(): string {
  return API_BASE;
}
