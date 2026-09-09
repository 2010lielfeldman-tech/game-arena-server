import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Modal, TextInput } from 'react-native';
import socket from '../services/socket';
import { colors } from '../theme';

export default function ServersScreen({ navigation }) {
  const [servers, setServers] = useState([]);
  const [modal, setModal] = useState(null); // 'create' | 'join' | null
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  const refresh = () => socket.send({ type: 'LIST_SERVERS' });

  useEffect(() => {
    const offList = socket.on('MY_SERVERS', m => setServers(m.servers));
    const offCreated = socket.on('SERVER_CREATED', () => { closeModal(); refresh(); });
    const offJoined = socket.on('SERVER_JOINED', () => { closeModal(); refresh(); });
    const offConnected = socket.on('_connected', refresh);
    refresh();
    const unsub = navigation.addListener('focus', refresh);
    return () => { offList(); offCreated(); offJoined(); offConnected(); unsub(); };
  }, [navigation]);

  const closeModal = () => { setModal(null); setName(''); setInviteCode(''); };

  const submitCreate = () => { if (name.trim()) socket.send({ type: 'CREATE_SERVER', name }); };
  const submitJoin = () => { if (inviteCode.trim()) socket.send({ type: 'JOIN_SERVER', inviteCode }); };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Servers</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity style={styles.headerBtn} onPress={() => setModal('join')}>
            <Text style={styles.headerBtnText}>Join</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.headerBtn, styles.headerBtnPrimary]} onPress={() => setModal('create')}>
            <Text style={styles.headerBtnText}>+ New</Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={servers}
        keyExtractor={s => s.id}
        contentContainerStyle={{ padding: 16 }}
        ListEmptyComponent={<Text style={styles.empty}>No servers yet. Create one or join with an invite code.</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.serverRow} onPress={() => navigation.navigate('ServerDetail', { server: item })}>
            <View style={styles.icon}><Text style={{ fontSize: 22 }}>{item.icon}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.serverName}>{item.name}</Text>
              <Text style={styles.serverMeta}>{item.memberCount} member{item.memberCount === 1 ? '' : 's'} · Invite: {item.inviteCode}</Text>
            </View>
          </TouchableOpacity>
        )}
      />

      <Modal visible={!!modal} transparent animationType="fade" onRequestClose={closeModal}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            {modal === 'create' ? (
              <>
                <Text style={styles.modalTitle}>Create a server</Text>
                <TextInput style={styles.input} placeholder="Server name" placeholderTextColor={colors.textMuted} value={name} onChangeText={setName} />
                <TouchableOpacity style={styles.modalBtn} onPress={submitCreate}><Text style={styles.modalBtnText}>Create</Text></TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.modalTitle}>Join a server</Text>
                <TextInput style={styles.input} placeholder="Invite code" placeholderTextColor={colors.textMuted} autoCapitalize="characters" value={inviteCode} onChangeText={setInviteCode} />
                <TouchableOpacity style={styles.modalBtn} onPress={submitJoin}><Text style={styles.modalBtnText}>Join</Text></TouchableOpacity>
              </>
            )}
            <TouchableOpacity onPress={closeModal}><Text style={styles.cancel}>Cancel</Text></TouchableOpacity>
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
  headerBtn: { backgroundColor: colors.bgElevated, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  headerBtnPrimary: { backgroundColor: colors.accent },
  headerBtnText: { color: colors.text, fontWeight: '600', fontSize: 13 },
  empty: { color: colors.textMuted, textAlign: 'center', marginTop: 40 },
  serverRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bgCard, borderRadius: 12, padding: 12, marginBottom: 10 },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  serverName: { color: colors.text, fontWeight: '700', fontSize: 15 },
  serverMeta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modalCard: { width: '100%', backgroundColor: colors.bgCard, borderRadius: 16, padding: 20 },
  modalTitle: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 14 },
  input: { backgroundColor: colors.bgElevated, color: colors.text, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 14 },
  modalBtn: { backgroundColor: colors.accent, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  modalBtnText: { color: '#fff', fontWeight: '700' },
  cancel: { color: colors.textMuted, textAlign: 'center', marginTop: 14 },
});
