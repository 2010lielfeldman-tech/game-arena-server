import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TextInput } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme';

const EMOJIS = ['🙂', '😎', '🚀', '🔥', '🎮', '🐱', '👾', '🌟', '🦊', '🐺'];
const SWATCHES = ['#5865F2', '#EB459E', '#57F287', '#FEE75C', '#ED4245', '#3dcfff', '#ff4dab'];

export default function ProfileScreen() {
  const { user, logout, updateProfile } = useAuth();
  const [color, setColor] = useState(user?.color || SWATCHES[0]);
  const [emoji, setEmoji] = useState(user?.emoji || EMOJIS[0]);

  const save = (patch) => { updateProfile(patch); };

  return (
    <View style={styles.container}>
      <View style={styles.avatarBig}><Text style={{ fontSize: 40 }}>{emoji}</Text></View>
      <Text style={styles.name}>{user?.username}</Text>

      <Text style={styles.label}>Emoji avatar</Text>
      <View style={styles.row}>
        {EMOJIS.map(e => (
          <TouchableOpacity key={e} style={[styles.emojiBtn, emoji === e && styles.selected]} onPress={() => { setEmoji(e); save({ emoji: e }); }}>
            <Text style={{ fontSize: 20 }}>{e}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Color</Text>
      <View style={styles.row}>
        {SWATCHES.map(c => (
          <TouchableOpacity key={c} style={[styles.swatch, { backgroundColor: c }, color === c && styles.selected]} onPress={() => { setColor(c); save({ color: c }); }} />
        ))}
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
        <Text style={styles.logoutText}>Sign Out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 24, alignItems: 'center' },
  avatarBig: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.bgCard, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
  name: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 12, marginBottom: 24 },
  label: { color: colors.textMuted, fontSize: 13, alignSelf: 'flex-start', marginBottom: 8, marginTop: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 8 },
  emojiBtn: { width: 44, height: 44, borderRadius: 10, backgroundColor: colors.bgCard, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 36, height: 36, borderRadius: 18 },
  selected: { borderWidth: 2, borderColor: '#fff' },
  logoutBtn: { marginTop: 40, backgroundColor: colors.danger, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 28 },
  logoutText: { color: '#fff', fontWeight: '700' },
});
