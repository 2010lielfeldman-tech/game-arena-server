import React, { useEffect, useState } from 'react';
import socket from '../services/socket';

export default function IncomingCallBanner({ onAccept }) {
  const [incoming, setIncoming] = useState(null);

  useEffect(() => {
    const off = socket.on('CALL_INCOMING', m => setIncoming(m));
    const offDeclined = socket.on('CALL_DECLINED', () => setIncoming(null));
    return () => { off(); offDeclined(); };
  }, []);

  if (!incoming) return null;

  const accept = () => { onAccept(incoming); setIncoming(null); };
  const decline = () => { socket.send({ type: 'CALL_DECLINE', dmId: incoming.dmId }); setIncoming(null); };

  return (
    <div className="incoming-call-banner">
      <div className="avatar-circle online">{incoming.video ? '🎥' : '📞'}</div>
      <div>
        <div style={{ fontWeight: 700 }}>Incoming call</div>
        <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>{incoming.from}</div>
      </div>
      <button className="primary-btn" style={{ width: 'auto', padding: '8px 16px', background: 'var(--danger)' }} onClick={decline}>Decline</button>
      <button className="primary-btn" style={{ width: 'auto', padding: '8px 16px', background: 'var(--online)' }} onClick={accept}>Accept</button>
    </div>
  );
}
