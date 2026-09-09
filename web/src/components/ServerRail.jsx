import React, { useEffect, useState } from 'react';
import socket from '../services/socket';
import Modal from './Modal';

export default function ServerRail({ view, onSelectDms, onSelectServer, onSelectProfile }) {
  const [servers, setServers] = useState([]);
  const [modal, setModal] = useState(null); // 'create' | 'join'
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  const refresh = () => socket.send({ type: 'LIST_SERVERS' });

  useEffect(() => {
    const offList = socket.on('MY_SERVERS', m => setServers(m.servers));
    const offCreated = socket.on('SERVER_CREATED', m => { closeModal(); refresh(); onSelectServer(m.server); });
    const offJoined = socket.on('SERVER_JOINED', m => { closeModal(); refresh(); onSelectServer(m.server); });
    const offConnected = socket.on('_connected', refresh);
    refresh();
    return () => { offList(); offCreated(); offJoined(); offConnected(); };
  }, []);

  const closeModal = () => { setModal(null); setName(''); setInviteCode(''); };
  const submitCreate = (e) => { e.preventDefault(); if (name.trim()) socket.send({ type: 'CREATE_SERVER', name }); };
  const submitJoin = (e) => { e.preventDefault(); if (inviteCode.trim()) socket.send({ type: 'JOIN_SERVER', inviteCode }); };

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
            <button className="primary-btn" type="submit">Join</button>
          </form>
        )}
        <div className="cancel-link" onClick={closeModal}>Cancel</div>
      </Modal>
    </div>
  );
}
