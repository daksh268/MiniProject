import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getToken, setToken } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch('/auth/me');
      setUser(res.user);
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email, password) => {
    const res = await apiFetch('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const loginVerified = async (payload) => {
    const res = await apiFetch('/auth/login-verified', {
      method: 'POST',
      body: payload,
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const register = async (payload) => {
    const res = await apiFetch('/auth/register', {
      method: 'POST',
      body: payload,
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const sendOtp = async (identifier, purpose) => {
    return apiFetch('/auth/otp/send', {
      method: 'POST',
      body: { identifier, purpose },
    });
  };

  const loginWithOtp = async (identifier, code) => {
    const res = await apiFetch('/auth/otp/verify-login', {
      method: 'POST',
      body: { identifier, code },
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const registerWithOtp = async (payload) => {
    const res = await apiFetch('/auth/otp/verify-register', {
      method: 'POST',
      body: payload,
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        loginVerified,
        register,
        sendOtp,
        loginWithOtp,
        registerWithOtp,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function roleHomePath(role) {
  switch (role) {
    case 'admin':
      return '/admin';
    case 'donor':
      return '/donor';
    case 'volunteer':
      return '/volunteer';
    case 'staff':
      return '/staff';
    default:
      return '/';
  }
}

export function roleLabel(role) {
  switch (role) {
    case 'admin':
      return 'Administrator';
    case 'donor':
      return 'Donor';
    case 'volunteer':
      return 'Volunteer';
    case 'staff':
      return 'Coordinator / Staff';
    default:
      return 'Guest';
  }
}
