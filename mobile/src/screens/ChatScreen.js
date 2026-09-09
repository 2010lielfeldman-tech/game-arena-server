import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, FlatList, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import socket from '../services/socket';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme';
import MessageBubble from '../components/MessageBubble';

export default function ChatScreen({ route, navigation }) {
  const { channelId, title, isDm } = route.params;
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [typingUser, setTypingUser] = useState(null);
  const typingTimeout = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    navigation.setOptions({
      title,
      headerRight: isDm ? () => (
        <View style={{ flexDirection: 'row', gap: 16, marginRight: 8 }}>
          <TouchableOpacity onPress={() => startCall(false)}><Text style={styles.headerIcon}>📞</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => startCall(true)}><Text style={styles.headerIcon}>🎥</Text></TouchableOpacity>
        </View>
      ) : undefined,
    });
  }, [navigation, title]);

  useEffect(() => {
    const offHistory = socket.on('CHANNEL_HISTORY', m => { if (m.channelId === channelId) setMessages(m.messages); });
    const offMsg = socket.on('MESSAGE', m => {
      if (m.message.channelId !== channelId) return;
      setMessages(prev => [...prev, m.message]);
    });
    const offTyping = socket.on('TYPING', m => {
      if (m.channelId !== channelId) return;
      setTypingUser(m.username);
      clearTimeout(typingTimeout.current);
      typingTimeout.current = setTimeout(() => setTypingUser(null), 2500);
    });
    socket.send({ type: 'JOIN_CHANNEL', channelId });
    return () => { offHistory(); offMsg(); offTyping(); clearTimeout(typingTimeout.current); };
  }, [channelId]);

  const startCall = (video) => {
    if (route.params.dmId) socket.send({ type: 'CALL_INVITE', dmId: route.params.dmId, video });
    navigation.navigate('Call', { channelId, title, video, group: false });
  };

  const send = () => {
    const t = text.trim();
    if (!t) return;
    socket.send({ type: 'SEND_MESSAGE', channelId, text: t });
    setText('');
  };

  const onChangeText = (t) => {
    setText(t);
    socket.send({ type: 'TYPING', channelId });
  };

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      base64: true,
      quality: 0.5,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const mime = asset.mimeType || 'image/jpeg';
    const dataUrl = `data:${mime};base64,${asset.base64}`;
    if (dataUrl.length > 3 * 1024 * 1024) {
      alert('Image too large — pick a smaller one.');
      return;
    }
    socket.send({ type: 'SEND_MESSAGE', channelId, text: '', media: { type: 'image', data: dataUrl } });
  };

  const data = useMemo(() => messages, [messages]);

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <FlatList
        ref={listRef}
        data={data}
        keyExtractor={m => m.id}
        renderItem={({ item }) => <MessageBubble message={item} mine={item.sender === user.username} />}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        contentContainerStyle={{ paddingVertical: 12 }}
      />
      {typingUser && <Text style={styles.typing}>{typingUser} is typing…</Text>}
      <View style={styles.inputBar}>
        <TouchableOpacity style={styles.attachBtn} onPress={pickImage}>
          <Text style={{ fontSize: 20 }}>📎</Text>
        </TouchableOpacity>
        <TextInput
          style={styles.input}
          placeholder="Message…"
          placeholderTextColor={colors.textMuted}
          value={text}
          onChangeText={onChangeText}
          multiline
        />
        <TouchableOpacity style={styles.sendBtn} onPress={send}>
          <Text style={styles.sendText}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  typing: { color: colors.textMuted, fontSize: 12, paddingHorizontal: 16, paddingBottom: 4 },
  inputBar: { flexDirection: 'row', alignItems: 'flex-end', padding: 10, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bgCard },
  attachBtn: { padding: 8, marginRight: 4 },
  input: { flex: 1, backgroundColor: colors.bgElevated, color: colors.text, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, maxHeight: 100 },
  sendBtn: { backgroundColor: colors.accent, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10, marginLeft: 8 },
  sendText: { color: '#fff', fontWeight: '700' },
  headerIcon: { fontSize: 20 },
});
