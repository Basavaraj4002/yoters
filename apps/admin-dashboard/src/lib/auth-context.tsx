'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import Cookies from 'js-cookie';
import { AdminAuthApiClient, api } from './api';

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'OWNER' | 'ADMIN' | 'SUPER_ADMIN' | 'USER';
  avatar?: string;
  lastLoginAt?: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const savedToken =
      Cookies.get('yoters_admin_token') ||
      (typeof window !== 'undefined' ? localStorage.getItem('yoters_admin_token') : null);
    const savedUserJson =
      Cookies.get('yoters_admin_user') ||
      (typeof window !== 'undefined' ? localStorage.getItem('yoters_admin_user') : null);

    if (savedToken) {
      setToken(savedToken);
      if (savedUserJson) {
        try {
          const parsed = JSON.parse(savedUserJson);
          setUser({
            ...parsed,
            name:
              parsed.name ||
              `${parsed.profile?.firstName || ''} ${parsed.profile?.lastName || ''}`.trim() ||
              parsed.email ||
              'Admin',
          });
        } catch {
          // ignore parsing error
        }
      }

      // Verify token against backend
      api
        .get('/admin/system-status')
        .catch(() => {
          logout();
        })
        .finally(() => {
          setIsLoading(false);
        });
    } else {
      setIsLoading(false);
    }
  }, []);

  const login = async (email: string, password: string) => {
    try {
      const data = await AdminAuthApiClient.login(email, password);
      if (data?.accessToken) {
        const rawUser = data.user || {};
        const normalizedUser: User = {
          id: rawUser.id || 'admin',
          email: rawUser.email || email,
          name:
            rawUser.name ||
            `${rawUser.profile?.firstName || ''} ${rawUser.profile?.lastName || ''}`.trim() ||
            'Admin',
          role: rawUser.role || 'ADMIN',
        };
        setToken(data.accessToken);
        setUser(normalizedUser);
        Cookies.set('yoters_admin_token', data.accessToken, { expires: 7 });
        Cookies.set('yoters_admin_user', JSON.stringify(normalizedUser), { expires: 7 });
        localStorage.setItem('yoters_admin_token', data.accessToken);
        localStorage.setItem('yoters_admin_user', JSON.stringify(normalizedUser));
        return { success: true };
      }
      return { success: false, error: 'Login failed: Token not received' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Invalid credentials' };
    }
  };

  const logout = async () => {
    setToken(null);
    setUser(null);
    Cookies.remove('yoters_admin_token');
    Cookies.remove('yoters_admin_user');
    if (typeof window !== 'undefined') {
      localStorage.removeItem('yoters_admin_token');
      localStorage.removeItem('yoters_admin_user');
    }
  };

  const refreshProfile = async () => {
    // Profile hydrated from login & local storage
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
