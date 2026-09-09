import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Modal, TextInput } from 'react-native';
import socket from '../services/socket';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme';

export default function ServerDetailScreen({ route, navigation }) {
  const initialServer = route.params.server;
  const { user } = useAuth();
  const [server, setServer] = useState(initialServer);
  const [members, setMembers] = useState([]);
  const [modal, setModal] = useState(false);
  const [chName, setChName] = useState('');
  const [chType, setChType] = useState('text');

  useEffect(() => {
    navigation.setOptions({ title: server.name });
    const offCreated = socket.on('CHANNEL_CREATED', m => {
      if (m.serverId !== server.id) return;
      setServer(s => ({ ...s, channels: [...s.channels, m.channel] }));
    });
    const offMembers = socket.on('SERVER_MEMBERS', m => { if (m.serverId === server.id) setMembers(m.members); });
    const offPresence = socket.on('PRESENCE', () => socket.send({ type: 'SERVER_MEMBERS', serverId: server.id }));
    socket.send({ type: 'SERVER_MEMBERS', serverId: server.id });
    return () => { offCreated(); offMembers(); offPresence(); };
  }, [server.id]);

  const isOwner = server.ownerUsername === user?.username;
  const textChannels = server.channels.filter(c => c.type === 'text');
  const voiceChannels = server.channels.filter(c => c.type === 'voice');

  const createChannel = () => {
    if (!chName.trim()) return;
    socket.send({ type: 'CREATE_CHANNEL', serverId: server.id, name: chName, channelType: chType });
    setModal(false); setChName('');
  };

  return (
    <View style={styles.container}>
      <View style={styles.inviteBanner}>
        <Text style={styles.inviteText}>Invite code: <Text style={{ fontWeight: '800' }}>{server.inviteCode}</Text></Text>
        {isOwner && <TouchableOpacity onPress={() => setModal(true)}><Text style={styles.addChannel}>+ Channel</Text></TouchableOpacity>}
      </View>

      <FlatList
        data={[{ header: 'TEXT CHANNELS' }, ...textChannels, { header: 'VOICE CHANNELS' }, ...voiceChannels]}
        keyExtractor={(item, i) => item.id || item.header || i.toString()}
        contentContainerStyle={{ padding: 16 }}
        renderItem={({ item }) => {
          if (item.header) return <Text style={styles.sectionHeader}>{item.header}</Text>;
          if (item.type === 'text') {
            return (
              <TouchableOpacity style={styles.channelRow} onPress={() => navigation.navigate('Chat', { channelId: item.id, title: `# ${item.name}` })}>
                <Text style={styles.hash}>#</Text>
                <Text style={styles.channelName}>{item.name}</Text>
              </TouchableOpacity>
            );
          }
          return (
            <TouchableOpacity style={styles.channelRow} onPress={() => navigation.navigate('Call', { channelId: item.id, title: item.name, group: true })}>
              <Text style={styles.hash}>🔊</Text>
              <Text style={styles.channelName}>{item.name}</Text>
            </TouchableOpacity>
          );
        }}
        ListFooterComponent={
          <View style={{ marginTop: 20 }}>
            <Text style={styles.sectionHeader}>MEMBERS — {members.length}</Text>
            {members.map(m => (
              <View key={m.username} style={styles.memberRow}>
                <View style={[styles.dot, { backgroundColor: m.online ? colors.online : colors.textMuted }]} />
                <Text style={{ fontSize: 16, marginRight: 6 }}>{m.emoji}</Text>
                <Text style={styles.channelName}>{m.username}</Text>
              </View>
            ))}
          </View>
        }
      />

      <Modal visible={modal} transparent animationType="fade" onRequestClose={() => setModal(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>New channel</Text>
            <TextInput style={styles.input} placeholder="channel-name" placeholderTextColor={colors.textMuted} value={chName} onChangeText={setChName} autoCapitalize="none" />
            <View style={{ flexDirection: 'row', marginBottom: 14, gap: 8 }}>
              <TouchableOpacity style={[styles.typeBtn, chType === 'text' && styles.typeBtnActive]} onPress={() => setChType('text')}>
                <Text style={styles.channelName}># Text</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.typeBtn, chType === 'voice' && styles.typeBtnActive]} onPress={() => setChType('voice')}>
                <Text style={styles.channelName}>🔊 Voice</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.modalBtn} onPress={createChannel}><Text style={styles.modalBtnText}>Create</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => setModal(false)}><Text style={styles.cancel}>Cancel</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  inviteBanner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, backgroundColor: colors.bgCard },
  inviteText: { color: colors.textMuted, fontSize: 13 },
  addChannel: { color: colors.accent, fontWeight: '700', fontSize: 13 },
  sectionHeader: { color: colors.textMuted, fontSize: 12, fontWeight: '700', marginTop: 12, marginBottom: 6, letterSpacing: 0.5 },
  channelRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 8, borderRadius: 8 },
  hash: { color: colors.textMuted, marginRight: 10, fontSize: 16, width: 20, textAlign: 'center' },
  channelName: { color: colors.text, fontSize: 15 },
  memberRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 10 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modalCard: { width: '100%', backgroundColor: colors.bgCard, borderRadius: 16, padding: 20 },
  modalTitle: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 14 },
  input: { backgroundColor: colors.bgElevated, color: colors.text, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 14 },
  typeBtn: { flex: 1, backgroundColor: colors.bgElevated, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  typeBtnActive: { backgroundColor: colors.accentSoft },
  modalBtn: { backgroundColor: colors.accent, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  modalBtnText: { color: '#fff', fontWeight: '700' },
  cancel: { color: colors.textMuted, textAlign: 'center', marginTop: 14 },
});
