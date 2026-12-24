import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, clearAuth, getStoredUser, getToken, setAuth } from '../api/client';

const AuthContext = createContext(null);

export const ROLE_HOME = {
  student: '/student',
  driver: '/driver',
  supervisor: '/supervisor',
  management: '/management',
};

export const ROLE_LABELS = {
  student: 'Student Portal',
  driver: 'Driver Operations',
  supervisor: 'Bus Supervisor Control Centre',
  management: 'College Management Oversight',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [loading, setLoading] = useState(() => Boolean(getToken()));

  const logout = useCallback(() => {
    clearAuth();
    setUser(null);
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get('/api/auth/me')
      .then((me) => {
        setAuth(token, me);
        setUser(me);
      })
      .catch(() => {
        clearAuth();
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const handler = () => setUser(null);
    window.addEventListener('campusride:unauthorized', handler);
    return () => window.removeEventListener('campusride:unauthorized', handler);
  }, []);

  const login = async (email, password) => {
    const data = await api.post('/api/auth/login', { email, password });
    setAuth(data.access_token, data.user);
    setUser(data.user);
    return data.user;
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, isAuthenticated: Boolean(user) }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
