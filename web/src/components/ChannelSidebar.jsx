import React, { useEffect, useState } from 'react';
import { createChannel, subscribeServerChannels } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import Modal from './Modal';

export default function ChannelSidebar({ server, activeChannelId, onSelectChannel, onServerUpdate }) {
  const { user } = useAuth();
  const [modal, setModal] = useState(false);
  const [chName, setChName] = useState('');
  const [chType, setChType] = useState('text');

  useEffect(() => {
    return subscribeServerChannels(server.id, channel => {
      onServerUpdate(s => (s.channels.some(c => c.id === channel.id) ? s : { ...s, channels: [...s.channels, channel] }));
    });
  }, [server.id]);

  const isOwner = server.ownerId === user?.id;
  const textChannels = server.channels.filter(c => c.type === 'text');
  const voiceChannels = server.channels.filter(c => c.type === 'voice');

  const submitCreate = async (e) => {
    e.preventDefault();
    if (!chName.trim()) return;
    const channel = await createChannel(server.id, chName, chType);
    onServerUpdate(s => ({ ...s, channels: [...s.channels, channel] }));
    setModal(false); setChName('');
  };

  return (
    <div className="sidebar">
      <div className="sidebar-header">
        <span>{server.icon} {server.name}</span>
        {isOwner && <button className="icon-btn" style={{ width: 28, height: 28, fontSize: 14 }} title="New channel" onClick={() => setModal(true)}>+</button>}
      </div>
      <div className="sidebar-body">
        <div className="sidebar-section">TEXT CHANNELS</div>
        {textChannels.map(c => (
          <button key={c.id} className={`sidebar-item ${activeChannelId === c.id ? 'active' : ''}`} onClick={() => onSelectChannel(c)}>
            <span>#</span><span>{c.name}</span>
          </button>
        ))}
        <div className="sidebar-section">VOICE CHANNELS</div>
        {voiceChannels.map(c => (
          <button key={c.id} className={`sidebar-item ${activeChannelId === c.id ? 'active' : ''}`} onClick={() => onSelectChannel(c)}>
            <span>🔊</span><span>{c.name}</span>
          </button>
        ))}
        <div style={{ marginTop: 20, color: 'var(--text-muted)', fontSize: 12 }}>Invite code: <b>{server.inviteCode}</b></div>
      </div>

      <Modal open={modal} onClose={() => setModal(false)}>
        <form onSubmit={submitCreate}>
          <h3>New channel</h3>
          <input className="field" placeholder="channel-name" value={chName} onChange={e => setChName(e.target.value)} autoFocus />
          <div className="type-toggle">
            <button type="button" className={chType === 'text' ? 'active' : ''} onClick={() => setChType('text')}># Text</button>
            <button type="button" className={chType === 'voice' ? 'active' : ''} onClick={() => setChType('voice')}>🔊 Voice</button>
          </div>
          <button className="primary-btn" type="submit">Create</button>
        </form>
        <div className="cancel-link" onClick={() => setModal(false)}>Cancel</div>
      </Modal>
    </div>
  );
}
