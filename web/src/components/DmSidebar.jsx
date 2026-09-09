import React, { useEffect, useState } from 'react';
import socket from '../services/socket';
import { useAuth } from '../context/AuthContext';
import Modal from './Modal';

function dmTitle(dm, myUsername) {
  if (dm.isGroup) return dm.name || dm.members.map(m => m.username).join(', ');
  const other = dm.members.find(m => m.username !== myUsername);
  return other ? other.username : 'Unknown';
}

export default function DmSidebar({ activeDmId, onSelectDm }) {
  const { user } = useAuth();
  const [dms, setDms] = useState([]);
  const [modal, setModal] = useState(false);
  const [username, setUsername] = useState('');

  const refresh = () => socket.send({ type: 'LIST_DMS' });

  useEffect(() => {
    const offList = socket.on('MY_DMS', m => setDms(m.dms));
    const offOpened = socket.on('DM_OPENED', m => { refresh(); onSelectDm(m.dm); });
    const offMsg = socket.on('MESSAGE', refresh);
    const offConnected = socket.on('_connected', refresh);
    refresh();
    return () => { offList(); offOpened(); offMsg(); offConnected(); };
  }, []);

  const openDm = (e) => {
    e.preventDefault();
    if (!username.trim()) return;
    socket.send({ type: 'OPEN_DM', username: username.trim() });
    setModal(false); setUsername('');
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
            <span>{d.isGroup ? '👥' : '👤'} {dmTitle(d, user.username)}</span>
          </button>
        ))}
      </div>

      <Modal open={modal} onClose={() => setModal(false)}>
        <form onSubmit={openDm}>
          <h3>Message someone</h3>
          <input className="field" placeholder="Username" value={username} onChange={e => setUsername(e.target.value)} autoFocus />
          <button className="primary-btn" type="submit">Start Chat</button>
        </form>
        <div className="cancel-link" onClick={() => setModal(false)}>Cancel</div>
      </Modal>
    </div>
  );
}
