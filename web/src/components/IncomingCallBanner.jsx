import React, { useEffect, useState } from 'react';
import { supabase, sendToUser } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';

export default function IncomingCallBanner({ onAccept }) {
  const { user } = useAuth();
  const [incoming, setIncoming] = useState(null);

  useEffect(() => {
    if (!user) return;
    const ch = supabase.channel(`user:${user.id}`)
      .on('broadcast', { event: 'call_incoming' }, ({ payload }) => setIncoming(payload))
      .on('broadcast', { event: 'call_declined' }, () => setIncoming(null))
      .subscribe();
    return () => supabase.removeChannel(ch);
  }, [user?.id]);

  if (!incoming) return null;

  const accept = () => { onAccept(incoming); setIncoming(null); };
  const decline = () => { sendToUser(incoming.fromId, 'call_declined', { dmId: incoming.dmId, by: user.id }); setIncoming(null); };

  return (
    <div className="incoming-call-banner">
      <div className="avatar-circle online">{incoming.video ? '🎥' : '📞'}</div>
      <div>
        <div style={{ fontWeight: 700 }}>Incoming call</div>
        <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>{incoming.fromUsername}</div>
      </div>
      <button className="primary-btn" style={{ width: 'auto', padding: '8px 16px', background: 'var(--danger)' }} onClick={decline}>Decline</button>
      <button className="primary-btn" style={{ width: 'auto', padding: '8px 16px', background: 'var(--online)' }} onClick={accept}>Accept</button>
    </div>
  );
}
