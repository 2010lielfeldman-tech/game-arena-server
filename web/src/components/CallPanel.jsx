import React from 'react';
import { useCall } from '../hooks/useCall';
import VideoTile from './VideoTile';

export default function CallPanel({ channelId, title, video, onHangup, onBack }) {
  const { localStream, remoteStreams, connecting, muted, cameraOn, toggleMute, toggleCamera } = useCall(channelId, { video: !!video });
  const remoteEntries = Object.entries(remoteStreams);

  return (
    <div className="main">
      <div className="main-header">
        <span style={{ display: 'flex', alignItems: 'center' }}>
          {onBack && <button className="back-btn" onClick={onBack} aria-label="Back">←</button>}
          {title}
        </span>
      </div>
      <div className="call-screen">
        {connecting ? (
          <div className="call-status">Connecting…</div>
        ) : (
          <div className="call-grid">
            {remoteEntries.length === 0 && <div className="call-status">Waiting for others to join…</div>}
            {remoteEntries.map(([username, stream]) => (
              <VideoTile key={username} stream={stream} label={username} className="call-tile" />
            ))}
          </div>
        )}

        {localStream && cameraOn && (
          <VideoTile stream={localStream} muted mirrored className="call-local-preview" />
        )}

        <div className="call-controls">
          <button className={`call-ctrl-btn ${muted ? 'active' : ''}`} onClick={toggleMute}>{muted ? '🔇' : '🎤'}</button>
          <button className={`call-ctrl-btn ${cameraOn ? 'active' : ''}`} onClick={toggleCamera}>{cameraOn ? '📷' : '📵'}</button>
          <button className="call-hangup-btn" onClick={onHangup}>📞</button>
        </div>
      </div>
    </div>
  );
}
