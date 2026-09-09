import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Modal, TextInput } from 'react-native';
import socket from '../services/socket';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme';

function dmTitle(dm, myUsername) {
  if (dm.isGroup) return dm.name || dm.members.map(m => m.username).join(', ');
  const other = dm.members.find(m => m.username !== myUsername);
  return other ? other.username : 'Unknown';
}

export default function DMsScreen({ navigation }) {
  const { user } = useAuth();
  const [dms, setDms] = useState([]);
  const [modal, setModal] = useState(false);
  const [username, setUsername] = useState('');

  const refresh = () => socket.send({ type: 'LIST_DMS' });

  useEffect(() => {
    const offList = socket.on('MY_DMS', m => setDms(m.dms));
    const offOpened = socket.on('DM_OPENED', () => refresh());
    const offMsg = socket.on('MESSAGE', () => refresh());
    const offConnected = socket.on('_connected', refresh);
    refresh();
    const unsub = navigation.addListener('focus', refresh);
    return () => { offList(); offOpened(); offMsg(); offConnected(); unsub(); };
  }, [navigation]);

  const openDm = () => {
    if (!username.trim()) return;
    socket.send({ type: 'OPEN_DM', username: username.trim() });
    setModal(false); setUsername('');
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Direct Messages</Text>
        <TouchableOpacity style={styles.headerBtn} onPress={() => setModal(true)}><Text style={styles.headerBtnText}>+ New</Text></TouchableOpacity>
      </View>

      <FlatList
        data={dms}
        keyExtractor={d => d.id}
        contentContainerStyle={{ padding: 16 }}
        ListEmptyComponent={<Text style={styles.empty}>No conversations yet. Start one with a username.</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.row}
            onPress={() => navigation.navigate('Chat', { channelId: item.id, title: dmTitle(item, user.username), dmId: item.id, isDm: true })}
          >
            <View style={[styles.avatar, item.online && styles.avatarOnline]}>
              <Text style={{ fontSize: 18 }}>{item.isGroup ? '👥' : '👤'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{dmTitle(item, user.username)}</Text>
              <Text style={styles.meta}>{item.online ? 'Online' : 'Offline'}</Text>
            </View>
          </TouchableOpacity>
        )}
      />

      <Modal visible={modal} transparent animationType="fade" onRequestClose={() => setModal(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Message someone</Text>
            <TextInput style={styles.input} placeholder="Username" placeholderTextColor={colors.textMuted} autoCapitalize="none" value={username} onChangeText={setUsername} />
            <TouchableOpacity style={styles.modalBtn} onPress={openDm}><Text style={styles.modalBtnText}>Start Chat</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => setModal(false)}><Text style={styles.cancel}>Cancel</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, paddingTop: 8 },
  title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  headerBtn: { backgroundColor: colors.accent, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  headerBtnText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 40 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bgCard, borderRadius: 12, padding: 12, marginBottom: 10 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center', marginRight: 12, borderWidth: 2, borderColor: 'transparent' },
  avatarOnline: { borderColor: colors.online },
  name: { color: colors.text, fontWeight: '700', fontSize: 15 },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modalCard: { width: '100%', backgroundColor: colors.bgCard, borderRadius: 16, padding: 20 },
  modalTitle: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 14 },
  input: { backgroundColor: colors.bgElevated, color: colors.text, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 14 },
  modalBtn: { backgroundColor: colors.accent, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  modalBtnText: { color: '#fff', fontWeight: '700' },
  cancel: { color: colors.textMuted, textAlign: 'center', marginTop: 14 },
});
