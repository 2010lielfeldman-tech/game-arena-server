import { useEffect, useRef, useState, useCallback } from 'react';
import { mediaDevices, RTCPeerConnection, RTCSessionDescription, RTCIceCandidate } from 'react-native-webrtc';
import socket from '../services/socket';
import { ICE_SERVERS } from '../config';

// Mesh WebRTC: every participant holds one RTCPeerConnection per other
// participant in the same channelId. Signaling (offer/answer/ICE) is relayed
// through the chat-server's VOICE_SIGNAL message type.
export function useCall(channelId, { video } = { video: false }) {
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({}); // username -> MediaStream
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(video);
  const [connecting, setConnecting] = useState(true);

  const peersRef = useRef(new Map()); // username -> RTCPeerConnection
  const localStreamRef = useRef(null);

  const makePeerConnection = useCallback((otherUsername) => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    localStreamRef.current?.getTracks().forEach(track => pc.addTrack(track, localStreamRef.current));

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        socket.send({ type: 'VOICE_SIGNAL', channelId, to: otherUsername, data: { kind: 'ice', candidate: e.candidate } });
      }
    };
    pc.ontrack = (e) => {
      setRemoteStreams(prev => ({ ...prev, [otherUsername]: e.streams[0] }));
    };
    peersRef.current.set(otherUsername, pc);
    return pc;
  }, [channelId]);

  const closePeer = useCallback((username) => {
    const pc = peersRef.current.get(username);
    if (pc) { pc.close(); peersRef.current.delete(username); }
    setRemoteStreams(prev => { const n = { ...prev }; delete n[username]; return n; });
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const stream = await mediaDevices.getUserMedia({ audio: true, video: video ? { facingMode: 'user' } : false });
      if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
      localStreamRef.current = stream;
      setLocalStream(stream);
      setConnecting(false);
      socket.send({ type: 'VOICE_JOIN', channelId });
    })();

    const offPeers = socket.on('VOICE_PEERS', async m => {
      if (m.channelId !== channelId) return;
      for (const username of m.peers) {
        const pc = makePeerConnection(username);
        const offer = await pc.createOffer({});
        await pc.setLocalDescription(offer);
        socket.send({ type: 'VOICE_SIGNAL', channelId, to: username, data: { kind: 'offer', sdp: offer.sdp } });
      }
    });

    const offJoined = socket.on('VOICE_PEER_JOINED', m => {
      if (m.channelId !== channelId) return;
      // Wait for their offer; nothing to do yet.
    });

    const offLeft = socket.on('VOICE_PEER_LEFT', m => {
      if (m.channelId !== channelId) return;
      closePeer(m.username);
    });

    const offSignal = socket.on('VOICE_SIGNAL', async m => {
      if (m.channelId !== channelId) return;
      const { from, data } = m;
      let pc = peersRef.current.get(from);
      if (data.kind === 'offer') {
        if (!pc) pc = makePeerConnection(from);
        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: data.sdp }));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.send({ type: 'VOICE_SIGNAL', channelId, to: from, data: { kind: 'answer', sdp: answer.sdp } });
      } else if (data.kind === 'answer') {
        if (pc) await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: data.sdp }));
      } else if (data.kind === 'ice') {
        if (pc && data.candidate) await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
      }
    });

    return () => {
      cancelled = true;
      offPeers(); offJoined(); offLeft(); offSignal();
      socket.send({ type: 'VOICE_LEAVE', channelId });
      peersRef.current.forEach(pc => pc.close());
      peersRef.current.clear();
      localStreamRef.current?.getTracks().forEach(t => t.stop());
    };
  }, [channelId, video, makePeerConnection, closePeer]);

  const toggleMute = () => {
    const next = !muted;
    localStreamRef.current?.getAudioTracks().forEach(t => { t.enabled = !next; });
    setMuted(next);
  };
  const toggleCamera = () => {
    const next = !cameraOn;
    localStreamRef.current?.getVideoTracks().forEach(t => { t.enabled = next; });
    setCameraOn(next);
  };

  return { localStream, remoteStreams, connecting, muted, cameraOn, toggleMute, toggleCamera };
}
