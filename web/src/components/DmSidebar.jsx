import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { listMyDms, openDm, subscribeMyDms } from '../lib/api';
import { onPresenceChange } from '../lib/presence';
import Modal from './Modal';

function dmTitle(dm, myId) {
  if (dm.isGroup) return dm.name || dm.members.map(m => m.username).join(', ');
  const other = dm.members.find(m => m.id !== myId);
  return other ? other.username : 'Unknown';
}

export default function DmSidebar({ activeDmId, onSelectDm }) {
  const { user } = useAuth();
  const [dms, setDms] = useState([]);
  const [onlineIds, setOnlineIds] = useState(new Set());
  const [modal, setModal] = useState(false);
  const [username, setUsername] = useState('');
  const [error, setError] = useState(null);

  const refresh = () => listMyDms(user.id, onlineIds).then(setDms).catch(() => {});

  useEffect(() => { refresh(); }, [user.id, onlineIds]);
  useEffect(() => onPresenceChange(setOnlineIds), []);
  useEffect(() => subscribeMyDms(user.id, refresh), [user.id]);

  const submitOpenDm = async (e) => {
    e.preventDefault();
    if (!username.trim()) return;
    try {
      const dm = await openDm(user.id, username);
      setModal(false); setUsername(''); setError(null);
      await refresh();
      onSelectDm(dm);
    } catch {
      setError('No user with that username');
    }
  };

  return (
    <div className="sidebar">
      <div className="sidebar-header">
        <span>Direct Messages</span>
        <button className="icon-btn" style={{ width: 28, height: 28, fontSize: 14 }} title="New DM" onClick={() => setModal(true)}>+</button>
      </div>
      <div className="sidebar-body">
        {dms.length === 0 && <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: 8 }}>No conversations yet.</div>}
        {dms.map(d => (
          <button key={d.id} className={`sidebar-item ${activeDmId === d.id ? 'active' : ''}`} onClick={() => onSelectDm(d)}>
            <span className="dot" style={{ background: d.online ? 'var(--online)' : 'var(--text-muted)' }} />
            <span>{d.isGroup ? '👥' : '👤'} {dmTitle(d, user.id)}</span>
          </button>
        ))}
      </div>

      <Modal open={modal} onClose={() => setModal(false)}>
        <form onSubmit={submitOpenDm}>
          <h3>Message someone</h3>
          <input className="field" placeholder="Username" value={username} onChange={e => setUsername(e.target.value)} autoFocus />
          {error && <div className="error-text">{error}</div>}
          <button className="primary-btn" type="submit">Start Chat</button>
        </form>
        <div className="cancel-link" onClick={() => setModal(false)}>Cancel</div>
      </Modal>
    </div>
  );
}
