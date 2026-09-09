import React, { useEffect, useState } from 'react';
import socket from '../services/socket';

export default function MemberList({ serverId }) {
  const [members, setMembers] = useState([]);

  useEffect(() => {
    const offMembers = socket.on('SERVER_MEMBERS', m => { if (m.serverId === serverId) setMembers(m.members); });
    const offPresence = socket.on('PRESENCE', () => socket.send({ type: 'SERVER_MEMBERS', serverId }));
    socket.send({ type: 'SERVER_MEMBERS', serverId });
    return () => { offMembers(); offPresence(); };
  }, [serverId]);

  return (
    <div className="member-list">
      <h4>MEMBERS — {members.length}</h4>
      {members.map(m => (
        <div className="member-row" key={m.username}>
          <span className="dot" style={{ width: 8, height: 8, borderRadius: 4, background: m.online ? 'var(--online)' : 'var(--text-muted)' }} />
          <span>{m.emoji}</span>
          <span>{m.username}</span>
        </div>
      ))}
    </div>
  );
}
