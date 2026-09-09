import React, { useState } from 'react';
import { useAuth } from './context/AuthContext';
import { sendToUser } from './lib/supabaseClient';
import AuthPage from './components/AuthPage';
import ServerRail from './components/ServerRail';
import ChannelSidebar from './components/ChannelSidebar';
import DmSidebar from './components/DmSidebar';
import MemberList from './components/MemberList';
import ChatPanel from './components/ChatPanel';
import CallPanel from './components/CallPanel';
import ProfilePanel from './components/ProfilePanel';
import IncomingCallBanner from './components/IncomingCallBanner';

function dmTitle(dm, myId) {
  if (dm.isGroup) return dm.name || dm.members.map(m => m.username).join(', ');
  const other = dm.members.find(m => m.id !== myId);
  return other ? other.username : 'Unknown';
}

export default function App() {
  const { status, user } = useAuth();
  const [rail, setRail] = useState('dms'); // dms | server | profile
  const [activeServer, setActiveServer] = useState(null);
  const [activeChannel, setActiveChannel] = useState(null);
  const [activeDm, setActiveDm] = useState(null);
  const [activeCall, setActiveCall] = useState(null); // {channelId, title, video, dmId}
  const [mobileView, setMobileView] = useState('list'); // list | detail — only matters below the mobile breakpoint

  if (status === 'booting') return null;
  if (status !== 'signedIn') return <AuthPage />;

  const selectServer = (server) => {
    setActiveServer(server); setRail('server'); setActiveCall(null); setMobileView('list');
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
    setMobileView('detail');
  };
  const selectDm = (dm) => { setActiveDm(dm); setRail('dms'); setActiveCall(null); setMobileView('detail'); };
  const startDmCall = (video) => {
    if (activeDm) {
      activeDm.members.filter(m => m.id !== user.id).forEach(m => {
        sendToUser(m.id, 'call_incoming', { dmId: activeDm.id, fromId: user.id, fromUsername: user.username, video });
      });
    }
    setActiveCall({ channelId: activeDm.id, dmId: activeDm.id, title: dmTitle(activeDm, user.id), video });
    setMobileView('detail');
  };
  const acceptIncoming = (incoming) => {
    setRail('dms');
    setActiveCall({ channelId: incoming.dmId, dmId: incoming.dmId, title: incoming.fromUsername, video: incoming.video });
    setMobileView('detail');
  };
  const backToList = () => setMobileView('list');

  return (
    <div className="app-shell" data-mobile-view={mobileView}>
      <ServerRail
        view={{ type: rail, server: activeServer }}
        onSelectDms={() => { setRail('dms'); setActiveCall(null); setMobileView('list'); }}
        onSelectServer={selectServer}
        onSelectProfile={() => { setRail('profile'); setActiveCall(null); setMobileView('detail'); }}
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
        <CallPanel channelId={activeCall.channelId} title={activeCall.title} video={activeCall.video} onHangup={() => { setActiveCall(null); backToList(); }} onBack={() => { setActiveCall(null); backToList(); }} />
      ) : rail === 'server' ? (
        activeChannel ? (
          <ChatPanel channelId={activeChannel.id} title={`# ${activeChannel.name}`} onBack={backToList} />
        ) : (
          <div className="main"><div className="empty-state">Pick a text channel to start chatting.</div></div>
        )
      ) : rail === 'dms' ? (
        activeDm ? (
          <ChatPanel
            channelId={activeDm.id}
            title={dmTitle(activeDm, user.id)}
            isDm
            dmId={activeDm.id}
            onStartCall={startDmCall}
            onBack={backToList}
          />
        ) : (
          <div className="main"><div className="empty-state">Pick a conversation or start a new one.</div></div>
        )
      ) : (
        <ProfilePanel onBack={backToList} />
      )}

      {rail === 'server' && activeServer && !activeCall && <MemberList serverId={activeServer.id} />}

      <IncomingCallBanner onAccept={acceptIncoming} />
    </div>
  );
}
