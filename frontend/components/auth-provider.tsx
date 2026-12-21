'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ApiError,
  apiRequest,
  getStoredToken,
  setStoredToken,
} from '@/lib/api';
import type {
  CompanySettings,
  RoleOption,
  UserProfile,
  UserRoleValue,
} from '@/lib/types';

interface AuthResponse {
  token?: string;
  user: UserProfile;
  company_settings: CompanySettings;
  roles: RoleOption[];
}

interface AuthContextValue {
  user: UserProfile | null;
  companySettings: CompanySettings | null;
  roles: RoleOption[];
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  setCompanySettings: (settings: CompanySettings) => void;
  hasPermission: (permission: string) => boolean;
  hasRole: (...allowed: UserRoleValue[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [companySettings, setCompanySettings] = useState<CompanySettings | null>(null);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setCompanySettings(null);
      setIsLoading(false);
      return;
    }

    try {
      const data = await apiRequest<AuthResponse>('/auth/me', { token });
      setUser(data.user);
      setCompanySettings(data.company_settings);
      setRoles(data.roles);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        setStoredToken(null);
        setUser(null);
        setCompanySettings(null);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const token = getStoredToken();
      if (!token) {
        await Promise.resolve();
        if (!cancelled) {
          setUser(null);
          setCompanySettings(null);
          setIsLoading(false);
        }
        return;
      }

      try {
        const data = await apiRequest<AuthResponse>('/auth/me', { token });
        if (!cancelled) {
          setUser(data.user);
          setCompanySettings(data.company_settings);
          setRoles(data.roles);
        }
      } catch (error) {
        if (
          !cancelled &&
          error instanceof ApiError &&
          (error.status === 401 || error.status === 403)
        ) {
          setStoredToken(null);
          setUser(null);
          setCompanySettings(null);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void init();

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      token: null,
      body: { email, password },
    });

    if (data.token) {
      setStoredToken(data.token);
    }
    setUser(data.user);
    setCompanySettings(data.company_settings);
    setRoles(data.roles);
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await apiRequest('/auth/logout', { method: 'POST' });
      }
    } catch {
      // Clear local session even if token already expired.
    } finally {
      setStoredToken(null);
      setUser(null);
      setCompanySettings(null);
    }
  }, []);

  const hasPermission = useCallback(
    (permission: string) => Boolean(user?.permissions.includes(permission)),
    [user],
  );

  const hasRole = useCallback(
    (...allowed: UserRoleValue[]) => Boolean(user && allowed.includes(user.role)),
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      companySettings,
      roles,
      isLoading,
      login,
      logout,
      refreshSession,
      setCompanySettings,
      hasPermission,
      hasRole,
    }),
    [
      user,
      companySettings,
      roles,
      isLoading,
      login,
      logout,
      refreshSession,
      hasPermission,
      hasRole,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
