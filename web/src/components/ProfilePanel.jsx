import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';

const EMOJIS = ['🙂', '😎', '🚀', '🔥', '🎮', '🐱', '👾', '🌟', '🦊', '🐺'];
const SWATCHES = ['#5865F2', '#EB459E', '#57F287', '#FEE75C', '#ED4245', '#3dcfff', '#ff4dab'];

export default function ProfilePanel({ onBack }) {
  const { user, logout, updateProfile } = useAuth();
  const [color, setColor] = useState(user?.color || SWATCHES[0]);
  const [emoji, setEmoji] = useState(user?.emoji || EMOJIS[0]);

  return (
    <div className="main" style={{ alignItems: 'center', padding: 40 }}>
      <div className="main-header">
        <span style={{ display: 'flex', alignItems: 'center' }}>
          {onBack && <button className="back-btn" onClick={onBack} aria-label="Back">←</button>}
          Profile
        </span>
      </div>
      <div style={{ maxWidth: 420, margin: '0 auto', padding: 24, textAlign: 'center' }}>
        <div className="avatar-circle" style={{ width: 84, height: 84, fontSize: 40, margin: '0 auto 12px' }}>{emoji}</div>
        <h2 style={{ margin: '0 0 24px' }}>{user?.username}</h2>

        <div style={{ textAlign: 'left', color: 'var(--text-muted)', fontSize: 13, marginBottom: 8 }}>Emoji avatar</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
          {EMOJIS.map(e => (
            <button key={e} className="icon-btn" style={{ borderRadius: 10, border: emoji === e ? '2px solid #fff' : 'none' }} onClick={() => { setEmoji(e); updateProfile({ emoji: e }); }}>{e}</button>
          ))}
        </div>

        <div style={{ textAlign: 'left', color: 'var(--text-muted)', fontSize: 13, marginBottom: 8 }}>Color</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 28 }}>
          {SWATCHES.map(c => (
            <button key={c} onClick={() => { setColor(c); updateProfile({ color: c }); }} style={{ width: 32, height: 32, borderRadius: 16, background: c, border: color === c ? '2px solid #fff' : 'none' }} />
          ))}
        </div>

        <button className="primary-btn" style={{ background: 'var(--danger)' }} onClick={logout}>Sign Out</button>
      </div>
    </div>
  );
}
