import { useEffect, useRef, useState, useCallback } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';
import { ICE_SERVERS } from '../config';

// Mesh WebRTC over Supabase Realtime: presence on a per-call channel tells
// everyone who else is in the call, and broadcast on that same channel
// relays SDP offers/answers/ICE candidates between specific peers (tagged
// with `to`/`from` user ids, filtered client-side — Realtime broadcast has
// no server-side per-recipient routing). To avoid both sides racing to
// create an offer for the same pair, only the peer with the lexicographically
// smaller user id initiates.
export function useCall(channelId, { video } = { video: false }) {
  const { user } = useAuth();
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({});
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(!!video);
  const [connecting, setConnecting] = useState(true);

  const peersRef = useRef(new Map());
  const localStreamRef = useRef(null);
  const realtimeRef = useRef(null);

  const makePeerConnection = useCallback((otherId) => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    localStreamRef.current?.getTracks().forEach(track => pc.addTrack(track, localStreamRef.current));
    pc.onicecandidate = (e) => {
      if (e.candidate) sendSignal(otherId, { kind: 'ice', candidate: e.candidate });
    };
    pc.ontrack = (e) => setRemoteStreams(prev => ({ ...prev, [otherId]: e.streams[0] }));
    peersRef.current.set(otherId, pc);
    return pc;
  }, []);

  const sendSignal = (to, data) => {
    realtimeRef.current?.send({ type: 'broadcast', event: 'signal', payload: { to, from: user.id, data } });
  };

  const closePeer = useCallback((otherId) => {
    const pc = peersRef.current.get(otherId);
    if (pc) { pc.close(); peersRef.current.delete(otherId); }
    setRemoteStreams(prev => { const n = { ...prev }; delete n[otherId]; return n; });
  }, []);

  const ensurePeer = useCallback(async (otherId) => {
    if (peersRef.current.has(otherId)) return;
    if (user.id > otherId) return; // the other side initiates
    const pc = makePeerConnection(otherId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    sendSignal(otherId, { kind: 'offer', sdp: offer.sdp });
  }, [makePeerConnection, user.id]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: !!video });
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
        localStreamRef.current = stream;
        setLocalStream(stream);
      } catch (err) {
        console.error('getUserMedia failed', err);
      } finally {
        if (!cancelled) setConnecting(false);
      }
    })();

    const ch = supabase.channel(`call:${channelId}`, { config: { presence: { key: user.id } } });
    realtimeRef.current = ch;

    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState();
      const peerIds = Object.keys(state).filter(id => id !== user.id);
      peerIds.forEach(id => ensurePeer(id));
      // drop anyone who's no longer present
      [...peersRef.current.keys()].forEach(id => { if (!peerIds.includes(id)) closePeer(id); });
    });

    ch.on('broadcast', { event: 'signal' }, async ({ payload }) => {
      if (payload.to !== user.id) return;
      const { from, data } = payload;
      let pc = peersRef.current.get(from);
      if (data.kind === 'offer') {
        if (!pc) pc = makePeerConnection(from);
        await pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: data.sdp }));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendSignal(from, { kind: 'answer', sdp: answer.sdp });
      } else if (data.kind === 'answer') {
        if (pc) await pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp: data.sdp }));
      } else if (data.kind === 'ice') {
        if (pc && data.candidate) { try { await pc.addIceCandidate(new RTCIceCandidate(data.candidate)); } catch {} }
      }
    });

    ch.subscribe(async status => { if (status === 'SUBSCRIBED') await ch.track({ joined_at: Date.now() }); });

    return () => {
      cancelled = true;
      supabase.removeChannel(ch);
      peersRef.current.forEach(pc => pc.close());
      peersRef.current.clear();
      localStreamRef.current?.getTracks().forEach(t => t.stop());
    };
  }, [channelId, video, user.id, ensurePeer, closePeer, makePeerConnection]);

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
