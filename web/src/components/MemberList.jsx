import React, { useEffect, useState } from 'react';
import { listServerMembers } from '../lib/api';
import { onPresenceChange } from '../lib/presence';

export default function MemberList({ serverId }) {
  const [members, setMembers] = useState([]);
  const [onlineIds, setOnlineIds] = useState(new Set());

  useEffect(() => { listServerMembers(serverId).then(setMembers).catch(() => {}); }, [serverId]);
  useEffect(() => onPresenceChange(setOnlineIds), []);

  return (
    <div className="member-list">
      <h4>MEMBERS — {members.length}</h4>
      {members.map(m => (
        <div className="member-row" key={m.id}>
          <span className="dot" style={{ width: 8, height: 8, borderRadius: 4, background: onlineIds.has(m.id) ? 'var(--online)' : 'var(--text-muted)' }} />
          <span>{m.emoji}</span>
          <span>{m.username}</span>
        </div>
      ))}
    </div>
  );
}
