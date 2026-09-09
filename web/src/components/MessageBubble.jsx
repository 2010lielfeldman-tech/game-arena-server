import React from 'react';

export default function MessageBubble({ message, mine }) {
  return (
    <div className={`msg-row ${mine ? 'mine' : ''}`}>
      <div className={`msg-bubble ${mine ? 'mine' : 'other'}`}>
        {!mine && <div className="msg-sender">{message.senderEmoji} {message.senderName}</div>}
        {message.media?.type === 'image' && <img className="msg-image" src={message.media.data} alt="" />}
        {message.media?.type === 'file' && (
          <div style={{ background: 'rgba(255,255,255,.1)', borderRadius: 8, padding: 8, marginBottom: 6 }}>
            📎 {message.media.name || 'file'}
          </div>
        )}
        {!!message.text && <div>{message.text}</div>}
        <div className="msg-time">{new Date(message.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
      </div>
    </div>
  );
}
