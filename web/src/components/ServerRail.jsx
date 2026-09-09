import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { listMyServers, createServer, joinServerByInvite } from '../lib/api';
import Modal from './Modal';

export default function ServerRail({ view, onSelectDms, onSelectServer, onSelectProfile }) {
  const { user } = useAuth();
  const [servers, setServers] = useState([]);
  const [modal, setModal] = useState(null); // 'create' | 'join'
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState(null);

  const refresh = () => listMyServers(user.id).then(setServers).catch(() => {});

  useEffect(() => { refresh(); }, [user.id]);

  const closeModal = () => { setModal(null); setName(''); setInviteCode(''); setError(null); };

  const submitCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const server = await createServer(user.id, name);
    closeModal(); await refresh(); onSelectServer(server);
  };
  const submitJoin = async (e) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    try {
      const server = await joinServerByInvite(user.id, inviteCode);
      closeModal(); await refresh(); onSelectServer(server);
    } catch {
      setError('No server found with that invite code');
    }
  };

  return (
    <div className="rail">
      <button className={`rail-btn ${view.type === 'dms' ? 'active' : ''}`} title="Direct Messages" onClick={onSelectDms}>💬</button>
      <div className="rail-sep" />
      {servers.map(s => (
        <button
          key={s.id}
          className={`rail-btn ${view.type === 'server' && view.server.id === s.id ? 'active' : ''}`}
          title={s.name}
          onClick={() => onSelectServer(s)}
        >
          {s.icon}
        </button>
      ))}
      <button className="rail-btn" title="Create a server" onClick={() => setModal('create')}>➕</button>
      <button className="rail-btn" title="Join a server" onClick={() => setModal('join')}>🔗</button>
      <div style={{ flex: 1 }} />
      <button className={`rail-btn ${view.type === 'profile' ? 'active' : ''}`} title="Profile" onClick={onSelectProfile}>👤</button>

      <Modal open={!!modal} onClose={closeModal}>
        {modal === 'create' ? (
          <form onSubmit={submitCreate}>
            <h3>Create a server</h3>
            <input className="field" placeholder="Server name" value={name} onChange={e => setName(e.target.value)} autoFocus />
            <button className="primary-btn" type="submit">Create</button>
          </form>
        ) : (
          <form onSubmit={submitJoin}>
            <h3>Join a server</h3>
            <input className="field" placeholder="Invite code" style={{ textTransform: 'uppercase' }} value={inviteCode} onChange={e => setInviteCode(e.target.value)} autoFocus />
            {error && <div className="error-text">{error}</div>}
            <button className="primary-btn" type="submit">Join</button>
          </form>
        )}
        <div className="cancel-link" onClick={closeModal}>Cancel</div>
      </Modal>
    </div>
  );
}
