import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import socket from '../services/socket';

const TOKEN_KEY = 'nexchat_token';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('booting'); // booting | signedOut | signedIn
  const [authError, setAuthError] = useState(null);
  const tokenRef = useRef(null);

  useEffect(() => {
    const offOk = socket.on('AUTH_OK', m => {
      tokenRef.current = m.token;
      AsyncStorage.setItem(TOKEN_KEY, m.token).catch(() => {});
      setUser(m.user);
      setAuthError(null);
      setStatus('signedIn');
    });
    const offErr = socket.on('AUTH_ERR', m => {
      setAuthError(m.code);
      setStatus('signedOut');
    });
    const offProfile = socket.on('PROFILE_UPDATED', m => setUser(m.user));
    const offConnected = socket.on('_connected', async () => {
      if (tokenRef.current) {
        socket.send({ type: 'RESUME', token: tokenRef.current });
      } else {
        const saved = await AsyncStorage.getItem(TOKEN_KEY);
        if (saved) { tokenRef.current = saved; socket.send({ type: 'RESUME', token: saved }); }
        else setStatus('signedOut');
      }
    });

    socket.connect();

    return () => { offOk(); offErr(); offProfile(); offConnected(); };
  }, []);

  const register = (username, password) => {
    socket.send({ type: 'REGISTER', username, password });
  };
  const login = (username, password) => {
    socket.send({ type: 'LOGIN', username, password });
  };
  const logout = async () => {
    tokenRef.current = null;
    await AsyncStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setStatus('signedOut');
  };
  const updateProfile = (patch) => socket.send({ type: 'UPDATE_PROFILE', ...patch });

  return (
    <AuthContext.Provider value={{ user, status, authError, register, login, logout, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
