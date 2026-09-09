import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { RTCView } from 'react-native-webrtc';
import { useCall } from '../hooks/useCall';
import { colors } from '../theme';

export default function CallScreen({ route, navigation }) {
  const { channelId, title, video } = route.params;
  const { localStream, remoteStreams, connecting, muted, cameraOn, toggleMute, toggleCamera } = useCall(channelId, { video: !!video });

  useEffect(() => { navigation.setOptions({ title: title || 'Call' }); }, [navigation, title]);

  const remoteEntries = Object.entries(remoteStreams);

  return (
    <View style={styles.container}>
      {connecting ? (
        <Text style={styles.status}>Connecting…</Text>
      ) : (
        <ScrollView contentContainerStyle={styles.grid}>
          {remoteEntries.length === 0 && <Text style={styles.status}>Waiting for others to join…</Text>}
          {remoteEntries.map(([username, stream]) => (
            <View key={username} style={styles.tile}>
              <RTCView streamURL={stream.toURL()} style={styles.video} objectFit="cover" />
              <Text style={styles.tileLabel}>{username}</Text>
            </View>
          ))}
        </ScrollView>
      )}

      {localStream && cameraOn && (
        <View style={styles.localPreview}>
          <RTCView streamURL={localStream.toURL()} style={styles.video} objectFit="cover" mirror />
        </View>
      )}

      <View style={styles.controls}>
        <TouchableOpacity style={[styles.ctrlBtn, muted && styles.ctrlBtnActive]} onPress={toggleMute}>
          <Text style={styles.ctrlIcon}>{muted ? '🔇' : '🎤'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.ctrlBtn, cameraOn && styles.ctrlBtnActive]} onPress={toggleCamera}>
          <Text style={styles.ctrlIcon}>{cameraOn ? '📷' : '📵'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.hangupBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.ctrlIcon}>📞</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  status: { color: colors.textMuted, textAlign: 'center', marginTop: 60, fontSize: 15 },
  grid: { flexGrow: 1, flexDirection: 'row', flexWrap: 'wrap', padding: 8, alignContent: 'flex-start' },
  tile: { width: '48%', aspectRatio: 0.8, margin: '1%', borderRadius: 12, overflow: 'hidden', backgroundColor: colors.bgCard },
  video: { flex: 1, backgroundColor: '#111' },
  tileLabel: { position: 'absolute', bottom: 6, left: 8, color: '#fff', fontWeight: '700', textShadowColor: '#000', textShadowRadius: 4 },
  localPreview: { position: 'absolute', bottom: 110, right: 16, width: 96, height: 130, borderRadius: 12, overflow: 'hidden', borderWidth: 2, borderColor: colors.accent },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: 20, paddingVertical: 24, paddingBottom: 40 },
  ctrlBtn: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.bgElevated, alignItems: 'center', justifyContent: 'center' },
  ctrlBtnActive: { backgroundColor: colors.accent },
  ctrlIcon: { fontSize: 24 },
  hangupBtn: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
});
