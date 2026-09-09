import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';

const ERROR_MESSAGES = {
  BAD_NAME: 'Username must be 2-20 characters (letters, numbers, _ . -)',
  BAD_PASS: 'Password must be at least 6 characters',
  NAME_TAKEN: 'That username is already taken',
  WRONG_CREDS: 'Wrong username or password',
  EXPIRED: 'Session expired, please sign in again',
  SIGNUP_FAILED: 'Could not create that account — try again',
};

export default function AuthPage() {
  const { login, register, authError } = useAuth();
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const submit = (e) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    if (mode === 'login') login(username, password);
    else register(username, password);
  };

  return (
    <div className="auth-screen">
      <div className="auth-logo">💬 NexChat</div>
      <div className="auth-tagline">Servers, channels, DMs and calls — all in one app</div>
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-tabs">
          <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Sign In</button>
          <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Sign Up</button>
        </div>
        <input className="field" placeholder="Username" autoCapitalize="none" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} />
        <input className="field" placeholder="Password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
        {authError && <div className="error-text">{ERROR_MESSAGES[authError] || authError}</div>}
        <button className="primary-btn" type="submit">{mode === 'login' ? 'Sign In' : 'Create Account'}</button>
      </form>
    </div>
  );
}
