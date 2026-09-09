import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme';

const ERROR_MESSAGES = {
  BAD_NAME: 'Username must be 2-20 characters',
  BAD_PASS: 'Password must be at least 4 characters',
  NAME_TAKEN: 'That username is already taken',
  WRONG_CREDS: 'Wrong username or password',
  EXPIRED: 'Session expired, please sign in again',
};

export default function AuthScreen() {
  const { login, register, authError } = useAuth();
  const [mode, setMode] = useState('login'); // login | register
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const submit = () => {
    if (!username.trim() || !password) return;
    if (mode === 'login') login(username, password);
    else register(username, password);
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Text style={styles.logo}>💬 NexChat</Text>
      <Text style={styles.tagline}>Servers, channels, DMs and calls — all in one app</Text>

      <View style={styles.card}>
        <View style={styles.tabs}>
          <TouchableOpacity style={[styles.tab, mode === 'login' && styles.tabActive]} onPress={() => setMode('login')}>
            <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>Sign In</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.tab, mode === 'register' && styles.tabActive]} onPress={() => setMode('register')}>
            <Text style={[styles.tabText, mode === 'register' && styles.tabTextActive]}>Sign Up</Text>
          </TouchableOpacity>
        </View>

        <TextInput
          style={styles.input}
          placeholder="Username"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          value={username}
          onChangeText={setUsername}
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          placeholderTextColor={colors.textMuted}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        {authError ? <Text style={styles.error}>{ERROR_MESSAGES[authError] || authError}</Text> : null}

        <TouchableOpacity style={styles.button} onPress={submit}>
          <Text style={styles.buttonText}>{mode === 'login' ? 'Sign In' : 'Create Account'}</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 24 },
  logo: { fontSize: 32, fontWeight: '800', color: colors.text, marginBottom: 4 },
  tagline: { color: colors.textMuted, marginBottom: 28, textAlign: 'center' },
  card: { width: '100%', maxWidth: 380, backgroundColor: colors.bgCard, borderRadius: 16, padding: 20 },
  tabs: { flexDirection: 'row', backgroundColor: colors.bgElevated, borderRadius: 10, marginBottom: 18, padding: 4 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  tabActive: { backgroundColor: colors.accent },
  tabText: { color: colors.textMuted, fontWeight: '600' },
  tabTextActive: { color: '#fff' },
  input: { backgroundColor: colors.bgElevated, color: colors.text, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12, fontSize: 15 },
  error: { color: colors.danger, marginBottom: 10, fontSize: 13 },
  button: { backgroundColor: colors.accent, borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
