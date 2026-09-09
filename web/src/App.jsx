import React, { useState } from 'react';
import { useAuth } from './context/AuthContext';
import socket from './services/socket';
import AuthPage from './components/AuthPage';
import ServerRail from './components/ServerRail';
import ChannelSidebar from './components/ChannelSidebar';
import DmSidebar from './components/DmSidebar';
import MemberList from './components/MemberList';
import ChatPanel from './components/ChatPanel';
import CallPanel from './components/CallPanel';
import ProfilePanel from './components/ProfilePanel';
import IncomingCallBanner from './components/IncomingCallBanner';

function dmTitle(dm, myUsername) {
  if (dm.isGroup) return dm.name || dm.members.map(m => m.username).join(', ');
  const other = dm.members.find(m => m.username !== myUsername);
  return other ? other.username : 'Unknown';
}

export default function App() {
  const { status, user } = useAuth();
  const [rail, setRail] = useState('dms'); // dms | server | profile
  const [activeServer, setActiveServer] = useState(null);
  const [activeChannel, setActiveChannel] = useState(null);
  const [activeDm, setActiveDm] = useState(null);
  const [activeCall, setActiveCall] = useState(null); // {channelId, title, video, dmId}

  if (status === 'booting') return null;
  if (status !== 'signedIn') return <AuthPage />;

  const selectServer = (server) => {
    setActiveServer(server); setRail('server'); setActiveCall(null);
    const firstText = server.channels.find(c => c.type === 'text');
    setActiveChannel(firstText || null);
  };
  const selectChannel = (channel) => {
    if (channel.type === 'voice') {
      setActiveCall({ channelId: channel.id, title: `${activeServer.icon} ${activeServer.name} — 🔊 ${channel.name}`, video: false });
    } else {
      setActiveChannel(channel);
      setActiveCall(null);
    }
  };
  const selectDm = (dm) => { setActiveDm(dm); setRail('dms'); setActiveCall(null); };
  const startDmCall = (video) => {
    if (activeDm) socket.send({ type: 'CALL_INVITE', dmId: activeDm.id, video });
    setActiveCall({ channelId: activeDm.id, dmId: activeDm.id, title: dmTitle(activeDm, user.username), video });
  };
  const acceptIncoming = (incoming) => {
    setRail('dms');
    setActiveCall({ channelId: incoming.dmId, dmId: incoming.dmId, title: incoming.from, video: incoming.video });
  };

  return (
    <div className="app-shell">
      <ServerRail
        view={{ type: rail, server: activeServer }}
        onSelectDms={() => { setRail('dms'); setActiveCall(null); }}
        onSelectServer={selectServer}
        onSelectProfile={() => { setRail('profile'); setActiveCall(null); }}
      />

      {rail === 'server' && activeServer && (
        <ChannelSidebar
          server={activeServer}
          activeChannelId={activeCall ? null : activeChannel?.id}
          onSelectChannel={selectChannel}
          onServerUpdate={setActiveServer}
        />
      )}
      {rail === 'dms' && <DmSidebar activeDmId={activeCall ? null : activeDm?.id} onSelectDm={selectDm} />}

      {activeCall ? (
        <CallPanel channelId={activeCall.channelId} title={activeCall.title} video={activeCall.video} onHangup={() => setActiveCall(null)} />
      ) : rail === 'server' ? (
        activeChannel ? (
          <ChatPanel channelId={activeChannel.id} title={`# ${activeChannel.name}`} />
        ) : (
          <div className="main"><div className="empty-state">Pick a text channel to start chatting.</div></div>
        )
      ) : rail === 'dms' ? (
        activeDm ? (
          <ChatPanel
            channelId={activeDm.id}
            title={dmTitle(activeDm, user.username)}
            isDm
            dmId={activeDm.id}
            onStartCall={startDmCall}
          />
        ) : (
          <div className="main"><div className="empty-state">Pick a conversation or start a new one.</div></div>
        )
      ) : (
        <ProfilePanel />
      )}

      {rail === 'server' && activeServer && !activeCall && <MemberList serverId={activeServer.id} />}

      <IncomingCallBanner onAccept={acceptIncoming} />
    </div>
  );
}
