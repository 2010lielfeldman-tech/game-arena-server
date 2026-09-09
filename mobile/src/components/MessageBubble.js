import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { colors } from '../theme';

export default function MessageBubble({ message, mine }) {
  return (
    <View style={[styles.row, mine && styles.rowMine]}>
      <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}>
        {!mine && <Text style={styles.sender}>{message.senderEmoji} {message.senderName}</Text>}
        {message.media?.type === 'image' && (
          <Image source={{ uri: message.media.data }} style={styles.image} resizeMode="cover" />
        )}
        {message.media?.type === 'file' && (
          <View style={styles.fileChip}>
            <Text style={styles.fileText}>📎 {message.media.name || 'file'}</Text>
          </View>
        )}
        {!!message.text && <Text style={[styles.text, mine && styles.textMine]}>{message.text}</Text>}
        <Text style={styles.time}>{new Date(message.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', marginVertical: 4, paddingHorizontal: 12 },
  rowMine: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '78%', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  bubbleMine: { backgroundColor: colors.bubbleMine, borderBottomRightRadius: 4 },
  bubbleOther: { backgroundColor: colors.bubbleOther, borderBottomLeftRadius: 4 },
  sender: { color: colors.accent, fontWeight: '700', fontSize: 12, marginBottom: 2 },
  text: { color: colors.text, fontSize: 15 },
  textMine: { color: '#fff' },
  time: { color: 'rgba(255,255,255,0.5)', fontSize: 10, marginTop: 4, alignSelf: 'flex-end' },
  image: { width: 200, height: 150, borderRadius: 10, marginBottom: 6 },
  fileChip: { backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 8, padding: 8, marginBottom: 6 },
  fileText: { color: colors.text, fontSize: 13 },
});
