import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { supabase, emailForUsername } from '../lib/supabaseClient';
import { startPresence } from '../lib/presence';
import { primeProfile } from '../lib/profileCache';

const AuthContext = createContext(null);

async function loadProfile(userId) {
  const { data } = await supabase.from('profiles').select('id, username, color, emoji').eq('id', userId).single();
  if (data) primeProfile(data);
  return data;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('booting'); // booting | signedOut | signedIn
  const [authError, setAuthError] = useState(null);
  const stopPresenceRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    async function enter(session) {
      const profile = await loadProfile(session.user.id);
      if (cancelled) return;
      setUser(profile ? { id: session.user.id, ...profile } : { id: session.user.id, username: session.user.email });
      setAuthError(null);
      setStatus('signedIn');
      stopPresenceRef.current?.();
      stopPresenceRef.current = startPresence(session.user.id);
    }
    function leave() {
      stopPresenceRef.current?.();
      stopPresenceRef.current = null;
      setUser(null);
      setStatus('signedOut');
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) enter(session); else if (!cancelled) setStatus('signedOut');
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) enter(session); else leave();
    });

    return () => { cancelled = true; sub.subscription.unsubscribe(); stopPresenceRef.current?.(); };
  }, []);

  const register = async (usernameRaw, password, color, emoji) => {
    setAuthError(null);
    const { data, error } = await supabase.functions.invoke('signup', {
      body: { username: usernameRaw, password, color, emoji },
    });
    if (error || data?.error) {
      setAuthError(data?.error || 'SIGNUP_FAILED');
      return;
    }
    await login(usernameRaw, password);
  };

  const login = async (usernameRaw, password) => {
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword({ email: emailForUsername(usernameRaw), password });
    if (error) setAuthError('WRONG_CREDS');
  };

  const logout = async () => { await supabase.auth.signOut(); };

  const updateProfile = async (patch) => {
    if (!user) return;
    const { error } = await supabase.from('profiles').update(patch).eq('id', user.id);
    if (!error) { setUser(prev => ({ ...prev, ...patch })); primeProfile({ ...user, ...patch }); }
  };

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
