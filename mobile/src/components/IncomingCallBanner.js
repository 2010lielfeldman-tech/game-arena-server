import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import socket from '../services/socket';
import { navigate } from '../navigation/navigationRef';
import { colors } from '../theme';

export default function IncomingCallBanner() {
  const [incoming, setIncoming] = useState(null); // {dmId, from, video}

  useEffect(() => {
    const off = socket.on('CALL_INCOMING', m => setIncoming(m));
    const offDeclined = socket.on('CALL_DECLINED', () => setIncoming(null));
    return () => { off(); offDeclined(); };
  }, []);

  if (!incoming) return null;

  const accept = () => {
    navigate('Call', { channelId: incoming.dmId, title: incoming.from, video: incoming.video, group: false });
    setIncoming(null);
  };
  const decline = () => {
    socket.send({ type: 'CALL_DECLINE', dmId: incoming.dmId });
    setIncoming(null);
  };

  return (
    <View style={styles.banner}>
      <Text style={styles.text}>
        {incoming.video ? '🎥' : '📞'} Incoming call from {incoming.from}
      </Text>
      <View style={styles.actions}>
        <TouchableOpacity style={[styles.btn, styles.decline]} onPress={decline}><Text style={styles.btnText}>Decline</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.btn, styles.accept]} onPress={accept}><Text style={styles.btnText}>Accept</Text></TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { position: 'absolute', top: 50, left: 16, right: 16, backgroundColor: colors.bgCard, borderRadius: 14, padding: 14, zIndex: 999, elevation: 10, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 10 },
  text: { color: colors.text, fontWeight: '600', marginBottom: 10 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  btn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  decline: { backgroundColor: colors.danger },
  accept: { backgroundColor: colors.online },
  btnText: { color: '#fff', fontWeight: '700' },
});
