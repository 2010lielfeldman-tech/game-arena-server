import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { fetchHistory, sendMessage, subscribeMessages, subscribeTyping } from '../lib/api';
import MessageBubble from './MessageBubble';
import { MAX_MEDIA_BYTES } from '../config';

export default function ChatPanel({ channelId, title, isDm, onStartCall, onBack }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [typingUser, setTypingUser] = useState(null);
  const typingTimeout = useRef(null);
  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setMessages([]);
    fetchHistory(channelId).then(msgs => { if (!cancelled) setMessages(msgs); }).catch(() => {});

    const offMessages = subscribeMessages(channelId, msg => {
      setMessages(prev => (prev.some(m => m.id === msg.id) ? prev : [...prev, msg]));
    });
    const typing = subscribeTyping(channelId, username => {
      if (username === user.username) return;
      setTypingUser(username);
      clearTimeout(typingTimeout.current);
      typingTimeout.current = setTimeout(() => setTypingUser(null), 2500);
    });
    typingRef.current = typing;

    return () => { cancelled = true; offMessages(); typing.unsubscribe(); clearTimeout(typingTimeout.current); };
  }, [channelId]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const send = () => {
    const t = text.trim();
    if (!t) return;
    sendMessage(channelId, user.id, t, null);
    setText('');
  };
  const onKeyDown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  const onChangeText = (e) => { setText(e.target.value); typingRef.current?.notifyTyping(user.username); };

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
      sendMessage(channelId, user.id, '', { type, data: dataUrl, name: file.name });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="main">
      <div className="main-header">
        <span style={{ display: 'flex', alignItems: 'center' }}>
          {onBack && <button className="back-btn" onClick={onBack} aria-label="Back">←</button>}
          {title}
        </span>
        {isDm && (
          <div style={{ display: 'flex', gap: 12 }}>
            <button className="icon-btn" title="Voice call" onClick={() => onStartCall(false)}>📞</button>
            <button className="icon-btn" title="Video call" onClick={() => onStartCall(true)}>🎥</button>
          </div>
        )}
      </div>

      <div className="chat-messages">
        {messages.map(m => <MessageBubble key={m.id} message={m} mine={m.sender === user.id} />)}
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
