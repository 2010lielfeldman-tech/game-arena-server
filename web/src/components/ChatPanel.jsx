import React, { useEffect, useRef, useState } from 'react';
import socket from '../services/socket';
import { useAuth } from '../context/AuthContext';
import MessageBubble from './MessageBubble';
import { MAX_MEDIA_BYTES } from '../config';

export default function ChatPanel({ channelId, title, isDm, dmId, onStartCall }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [typingUser, setTypingUser] = useState(null);
  const typingTimeout = useRef(null);
  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    setMessages([]);
    const offHistory = socket.on('CHANNEL_HISTORY', m => { if (m.channelId === channelId) setMessages(m.messages); });
    const offMsg = socket.on('MESSAGE', m => { if (m.message.channelId === channelId) setMessages(prev => [...prev, m.message]); });
    const offTyping = socket.on('TYPING', m => {
      if (m.channelId !== channelId) return;
      setTypingUser(m.username);
      clearTimeout(typingTimeout.current);
      typingTimeout.current = setTimeout(() => setTypingUser(null), 2500);
    });
    socket.send({ type: 'JOIN_CHANNEL', channelId });
    return () => { offHistory(); offMsg(); offTyping(); clearTimeout(typingTimeout.current); };
  }, [channelId]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const send = () => {
    const t = text.trim();
    if (!t) return;
    socket.send({ type: 'SEND_MESSAGE', channelId, text: t });
    setText('');
  };
  const onKeyDown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  const onChangeText = (e) => { setText(e.target.value); socket.send({ type: 'TYPING', channelId }); };

  const pickFile = () => fileInputRef.current?.click();
  const onFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      if (dataUrl.length > MAX_MEDIA_BYTES) { alert('File too large — pick something smaller.'); return; }
      const type = file.type.startsWith('image/') ? 'image' : 'file';
      socket.send({ type: 'SEND_MESSAGE', channelId, text: '', media: { type, data: dataUrl, name: file.name } });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="main">
      <div className="main-header">
        <span>{title}</span>
        {isDm && (
          <div style={{ display: 'flex', gap: 12 }}>
            <button className="icon-btn" title="Voice call" onClick={() => onStartCall(false)}>📞</button>
            <button className="icon-btn" title="Video call" onClick={() => onStartCall(true)}>🎥</button>
          </div>
        )}
      </div>

      <div className="chat-messages">
        {messages.map(m => <MessageBubble key={m.id} message={m} mine={m.sender === user.username} />)}
        <div ref={bottomRef} />
      </div>
      {typingUser && <div className="typing-indicator">{typingUser} is typing…</div>}

      <div className="chat-input-bar">
        <button className="icon-btn" title="Attach" onClick={pickFile}>📎</button>
        <input ref={fileInputRef} type="file" accept="image/*,application/pdf" style={{ display: 'none' }} onChange={onFileChange} />
        <textarea rows={1} placeholder="Message…" value={text} onChange={onChangeText} onKeyDown={onKeyDown} />
        <button className="send-btn" onClick={send}>Send</button>
      </div>
    </div>
  );
}
