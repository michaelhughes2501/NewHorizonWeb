/**
 * NEW HORIZON — Mobile App (iOS & Android)
 * React Native + Expo
 *
 * Talks to the same New Horizon API as the website (new-horizon-web/server),
 * with sign-in through Neon Auth. Set EXPO_PUBLIC_WEB_URL and
 * EXPO_PUBLIC_NEON_AUTH_URL (see README.md) before building.
 *
 * Store requirements covered here: account deletion in the app (Profile),
 * reporting members and messages, blocking members, and links to the
 * privacy policy.
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, FlatList,
  StyleSheet, Platform, StatusBar, Dimensions, Animated, KeyboardAvoidingView,
  Alert, ActivityIndicator, Switch, Modal, Linking, RefreshControl,
  SafeAreaView,
} from 'react-native';
import { API_URL, AUTH_URL, BACKEND_READY, PRIVACY_URL, TERMS_URL, DELETE_INFO_URL } from './src/config';
import { createAuth } from './src/auth';
import { createApi } from './src/api';
import { FEED_FILTERS, POST_CATEGORIES, validatePost, filterPosts, likeCountOf, toggleSetMember } from './src/feed';
import { detectScam, validateOutgoingMessage, pickStarters, MESSAGE_MAX } from './src/safety';
import { commonGroundText } from './src/match';
import { RESOURCE_CATEGORIES, detectTopic, categoryFor, isSafeResourceUrl } from './src/resources';

// ─── CONFIG ────────────────────────────────────────────────────────────────────
const { width: W } = Dimensions.get('window');
const MESSAGE_POLL_MS = 5000;

// ─── DESIGN TOKENS ─────────────────────────────────────────────────────────────
const T = {
  gold: '#B8975A', goldL: '#D4B07A', charcoal: '#1C1C1E',
  slate: '#4A4A52', mist: '#E8E4DC', ivory: '#FAF8F4',
  cream: '#F5F0E8', white: '#FFFFFF', success: '#3D7A5F',
  successL: '#EAF3E8', rose: '#8B4A5A', roseL: '#F5EAE8',
  info: '#2C6FAC', infoL: '#E8F0FA',
  // Platform-specific safe areas
  statusBar: Platform.OS === 'ios' ? 44 : StatusBar.currentHeight || 0,
  tabBar: Platform.OS === 'ios' ? 83 : 60,
};

const font = {
  display: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  body: Platform.OS === 'ios' ? 'System' : 'sans-serif',
};

// ─── BACKEND ───────────────────────────────────────────────────────────────────
const auth = createAuth({ authUrl: AUTH_URL });
let signedOutHandler = () => {};
const api = createApi({
  baseUrl: API_URL,
  getToken: () => auth.getToken(),
  onSignedOut: () => signedOutHandler(),
});

const initialsOf = (name = '') =>
  name.split(/\s+/).filter(Boolean).map((n) => n[0]).join('').toUpperCase().slice(0, 2) || '?';

const timeOf = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return 'Now';
  if (mins < 60) return `${mins}m ago`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)}h ago`;
  return d.toLocaleDateString();
};

const clockOf = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');

const showError = (title, err) => Alert.alert(title, err?.message || 'Please try again.');

const openLink = (url) => {
  if (url) Linking.openURL(url).catch(() => Alert.alert('Could not open the page', url));
};

// ─── SHARED COMPONENTS ─────────────────────────────────────────────────────────
const Avatar = ({ initials, size = 44, color = T.gold, online = false }) => (
  <View style={{ position: 'relative' }}>
    <View style={{
      width: size, height: size, borderRadius: size / 2,
      backgroundColor: color, alignItems: 'center', justifyContent: 'center',
    }}>
      <Text style={{ color: T.white, fontWeight: '700', fontSize: size * 0.32 }}>{initials}</Text>
    </View>
    {online && (
      <View style={{
        position: 'absolute', bottom: 1, right: 1,
        width: 10, height: 10, borderRadius: 5,
        backgroundColor: T.success, borderWidth: 2, borderColor: T.white,
      }} />
    )}
  </View>
);

const GoldButton = ({ title, onPress, outline = false, loading = false, small = false, disabled = false }) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.8}
    disabled={disabled || loading}
    accessibilityRole="button"
    style={{
      backgroundColor: outline ? 'transparent' : T.gold,
      borderWidth: outline ? 1.5 : 0,
      borderColor: T.gold,
      borderRadius: 10,
      paddingVertical: small ? 8 : 13,
      paddingHorizontal: small ? 16 : 24,
      alignItems: 'center',
      flexDirection: 'row',
      justifyContent: 'center',
      gap: 8,
      opacity: disabled ? 0.5 : 1,
    }}
  >
    {loading && <ActivityIndicator color={outline ? T.gold : T.white} size="small" />}
    <Text style={{ color: outline ? T.gold : T.white, fontWeight: '600', fontSize: small ? 13 : 15 }}>{title}</Text>
  </TouchableOpacity>
);

const Badge = ({ label, color = T.gold }) => (
  <View style={{ backgroundColor: color + '20', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3, borderWidth: 1, borderColor: color + '40' }}>
    <Text style={{ color, fontSize: 11, fontWeight: '600' }}>{label}</Text>
  </View>
);

const Card = ({ children, style = {} }) => (
  <View style={{ backgroundColor: T.white, borderRadius: 16, borderWidth: 1, borderColor: T.mist, padding: 16, marginBottom: 12, ...style }}>
    {children}
  </View>
);

const Header = ({ title, subtitle, right }) => (
  <View style={{ backgroundColor: T.white, paddingTop: T.statusBar + 8, paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: T.mist, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
    <View style={{ flex: 1 }}>
      <Text style={{ fontFamily: font.display, fontSize: 26, fontWeight: '300', color: T.charcoal }}>{title}</Text>
      {subtitle ? <Text style={{ fontSize: 13, color: T.slate, marginTop: 2 }}>{subtitle}</Text> : null}
    </View>
    {right}
  </View>
);

const Empty = ({ text }) => (
  <Text style={{ textAlign: 'center', color: T.slate, marginTop: 40, paddingHorizontal: 30, lineHeight: 20 }}>{text}</Text>
);

const Loading = () => (
  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: T.ivory }}>
    <ActivityIndicator color={T.gold} size="large" />
  </View>
);

const MoreButton = ({ onPress, label = 'More options' }) => (
  <TouchableOpacity onPress={onPress} accessibilityLabel={label} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} style={{ paddingHorizontal: 6 }}>
    <Text style={{ fontSize: 20, color: T.slate }}>•••</Text>
  </TouchableOpacity>
);

// ─── REPORT AND BLOCK ──────────────────────────────────────────────────────────
const REPORT_REASONS = [
  'Harassment or threats',
  'Spam or a scam',
  'Hate speech',
  'Sexual or violent content',
  'Pretending to be someone else',
  'Something else',
];

// Report a member or a message. Reports go to New Horizon's moderators.
function ReportSheet({ target, onClose, onBlock }) {
  const [reason, setReason] = useState(null);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => { setReason(null); setDetails(''); }, [target]);

  const submit = async () => {
    if (!reason) return;
    setSending(true);
    try {
      await api.report(target.type, target.id, reason, details.trim());
      onClose();
      Alert.alert(
        'Thanks for telling us',
        'Our moderators will review it. You can also block this member so they can’t reach you.',
        target.userId
          ? [{ text: 'Not now' }, { text: 'Block', style: 'destructive', onPress: () => onBlock(target.userId, target.name) }]
          : [{ text: 'OK' }],
      );
    } catch (e) {
      showError('The report was not sent', e);
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={!!target} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {target && (
        <SafeAreaView style={{ flex: 1, backgroundColor: T.white }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: T.mist }}>
            <Text style={{ fontFamily: font.display, fontSize: 22, fontWeight: '600' }}>
              {target.type === 'message' ? 'Report message' : target.type === 'post' ? 'Report post' : `Report ${target.name || 'member'}`}
            </Text>
            <TouchableOpacity onPress={onClose} accessibilityLabel="Close"><Text style={{ fontSize: 22, color: T.slate }}>×</Text></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 10 }}>
            <Text style={{ fontSize: 14, color: T.slate, marginBottom: 6 }}>What's wrong?</Text>
            {REPORT_REASONS.map((r) => (
              <TouchableOpacity key={r} onPress={() => setReason(r)} accessibilityRole="radio" accessibilityState={{ selected: reason === r }}
                style={{ padding: 14, borderRadius: 10, borderWidth: 1, borderColor: reason === r ? T.gold : T.mist, backgroundColor: reason === r ? T.gold + '12' : T.white }}>
                <Text style={{ fontSize: 15, color: T.charcoal }}>{r}</Text>
              </TouchableOpacity>
            ))}
            <Text style={{ fontSize: 13, fontWeight: '600', marginTop: 10, color: T.charcoal }}>Anything else we should know? (optional)</Text>
            <TextInput value={details} onChangeText={setDetails} multiline maxLength={1000} placeholder="Add details" placeholderTextColor={T.slate}
              style={{ ...styles.input, height: 100 }} textAlignVertical="top" />
            <View style={{ marginTop: 10 }}>
              <GoldButton title="Send report" onPress={submit} loading={sending} disabled={!reason} />
            </View>
          </ScrollView>
        </SafeAreaView>
      )}
    </Modal>
  );
}

// ─── AUTH SCREEN ───────────────────────────────────────────────────────────────
function AuthScreen({ onSignedIn }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 700, useNativeDriver: true }).start();
  }, [fadeAnim]);

  const handleAuth = async () => {
    setError('');
    if (!BACKEND_READY) { setError('This build is not connected to New Horizon yet.'); return; }
    if (!email.trim() || !password) { setError('Enter your email and password.'); return; }
    if (mode === 'register') {
      if (name.trim().length < 2) { setError('Enter your name (at least 2 letters).'); return; }
      if (password.length < 8) { setError('Use a password of at least 8 characters.'); return; }
    }
    setLoading(true);
    try {
      if (mode === 'login') {
        await auth.signIn(email, password);
        await onSignedIn();
      } else {
        const { signedIn } = await auth.signUp({ name, email, password });
        if (signedIn) await onSignedIn();
        else { setMode('login'); setError('Check your email to confirm your account, then sign in.'); }
      }
    } catch (e) {
      setError(e?.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: T.charcoal }}>
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: T.charcoal, paddingTop: 48, paddingBottom: 40, paddingHorizontal: 28, alignItems: 'center' }}>
            <View style={{ width: 52, height: 52, borderRadius: 14, backgroundColor: T.gold, alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
              <Text style={{ color: T.white, fontSize: 24 }}>✦</Text>
            </View>
            <Text style={{ fontFamily: font.display, fontSize: 32, color: T.white, fontWeight: '300', textAlign: 'center', marginBottom: 8 }}>
              New Horizon
            </Text>
            <Text style={{ fontSize: 14, color: '#9A9AAA', textAlign: 'center', lineHeight: 22, maxWidth: 280 }}>
              A dignified space for returning citizens to connect, find work, and rebuild.
            </Text>
          </View>

          <Animated.View style={{ backgroundColor: T.ivory, flex: 1, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 28, opacity: fadeAnim }}>
            <Text style={{ fontFamily: font.display, fontSize: 26, fontWeight: '600', marginBottom: 6, color: T.charcoal }}>
              {mode === 'login' ? 'Welcome Back' : 'Create Account'}
            </Text>
            <Text style={{ fontSize: 14, color: T.slate, marginBottom: 28 }}>
              {mode === 'login' ? 'Sign in to continue your journey.' : 'Join others rebuilding with dignity.'}
            </Text>

            {mode === 'register' && (
              <View style={{ marginBottom: 14 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', marginBottom: 6, color: T.charcoal }}>Full Name</Text>
                <TextInput value={name} onChangeText={setName} placeholder="Your full name" autoComplete="name" textContentType="name" style={styles.input} placeholderTextColor={T.slate} />
              </View>
            )}
            <View style={{ marginBottom: 14 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', marginBottom: 6, color: T.charcoal }}>Email Address</Text>
              <TextInput value={email} onChangeText={setEmail} placeholder="you@email.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" style={styles.input} placeholderTextColor={T.slate} />
            </View>
            <View style={{ marginBottom: 20 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', marginBottom: 6, color: T.charcoal }}>Password</Text>
              <TextInput value={password} onChangeText={setPassword} placeholder="••••••••" secureTextEntry
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'} textContentType={mode === 'login' ? 'password' : 'newPassword'}
                style={styles.input} placeholderTextColor={T.slate} />
            </View>

            {error ? (
              <View style={{ backgroundColor: T.roseL, padding: 12, borderRadius: 8, marginBottom: 14 }}>
                <Text style={{ color: T.rose, fontSize: 13 }}>{error}</Text>
              </View>
            ) : null}

            <GoldButton title={mode === 'login' ? 'Sign In' : 'Create Account'} onPress={handleAuth} loading={loading} />

            {mode === 'register' && (
              <Text style={{ fontSize: 12, color: T.slate, textAlign: 'center', marginTop: 12, lineHeight: 18 }}>
                By creating an account you confirm you're 18 or older and agree to our{' '}
                <Text style={{ color: T.gold, fontWeight: '600' }} onPress={() => openLink(TERMS_URL)}>terms of use</Text> and{' '}
                <Text style={{ color: T.gold, fontWeight: '600' }} onPress={() => openLink(PRIVACY_URL)}>privacy policy</Text>.
              </Text>
            )}

            <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 24 }}>
              <Text style={{ fontSize: 14, color: T.slate }}>{mode === 'login' ? "Don't have an account? " : 'Already have one? '}</Text>
              <TouchableOpacity onPress={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
                <Text style={{ fontSize: 14, color: T.gold, fontWeight: '600' }}>{mode === 'login' ? 'Sign Up' : 'Sign In'}</Text>
              </TouchableOpacity>
            </View>

            <View style={{ backgroundColor: T.white, borderRadius: 10, padding: 14, marginTop: 20, flexDirection: 'row', gap: 10, borderWidth: 1, borderColor: T.mist }}>
              <Text style={{ fontSize: 16 }}>🔒</Text>
              <Text style={{ fontSize: 12, color: T.slate, flex: 1, lineHeight: 18 }}>
                Your data is never sold. Your offense category is never shown to other members.
              </Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ─── HOME / DASHBOARD TAB ──────────────────────────────────────────────────────
function HomeTab({ user, onNavigate, counts }) {
  const [posts, setPosts] = useState([]);
  const slideAnim = useRef(new Animated.Value(30)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: 0, duration: 500, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
    ]).start();
    api.posts().then(setPosts).catch(() => setPosts([]));
  }, [slideAnim, fadeAnim]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const quickActions = [
    { icon: '♡', label: 'Connect', tab: 'Connect', color: T.rose },
    { icon: '💼', label: 'Jobs', tab: 'Jobs', color: T.success },
    { icon: '🔔', label: 'Alerts', tab: 'Notifications', color: T.info },
    { icon: '🧭', label: 'Find help', tab: 'Help', color: T.gold },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: T.ivory }} contentContainerStyle={{ paddingBottom: T.tabBar + 20 }}>
      <View style={{ backgroundColor: T.charcoal, paddingTop: T.statusBar + 16, paddingBottom: 28, paddingHorizontal: 20 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <View>
            <Text style={{ color: '#9A9AAA', fontSize: 13 }}>{greeting} ✦</Text>
            <Text style={{ fontFamily: font.display, fontSize: 24, color: T.white, fontWeight: '300', marginTop: 2 }}>
              {user?.name?.split(' ')[0]}
            </Text>
          </View>
          <Avatar initials={user?.avatar || initialsOf(user?.name)} size={40} />
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[['✉', counts.messages, 'Unread messages', 'Messages'], ['🔔', counts.notifications, 'New alerts', 'Notifications']].map(([icon, val, lbl, tab]) => (
            <TouchableOpacity key={lbl} onPress={() => onNavigate(tab)} style={{ flex: 1, backgroundColor: 'rgba(255,255,255,.08)', borderRadius: 12, padding: 12, alignItems: 'center' }}>
              <Text style={{ fontSize: 16 }}>{icon}</Text>
              <Text style={{ color: T.gold, fontSize: 20, fontWeight: '700', marginVertical: 2 }}>{val}</Text>
              <Text style={{ color: '#9A9AAA', fontSize: 11 }}>{lbl}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <Animated.View style={{ padding: 20, opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
        <Text style={{ fontSize: 16, fontWeight: '600', color: T.charcoal, marginBottom: 14 }}>Quick Actions</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 24 }}>
          {quickActions.map((q) => (
            <TouchableOpacity key={q.tab} onPress={() => onNavigate(q.tab)} activeOpacity={0.7}
              style={{ flex: 1, backgroundColor: T.white, borderRadius: 14, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: T.mist }}>
              <Text style={{ fontSize: 22, marginBottom: 6 }}>{q.icon}</Text>
              <Text style={{ fontSize: 12, color: T.slate, fontWeight: '500' }}>{q.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <Text style={{ fontSize: 16, fontWeight: '600', color: T.charcoal }}>From the community</Text>
          <TouchableOpacity onPress={() => onNavigate('Community')} accessibilityRole="button">
            <Text style={{ fontSize: 13, color: T.gold, fontWeight: '600' }}>See all ›</Text>
          </TouchableOpacity>
        </View>
        {posts.length === 0 && <Text style={{ fontSize: 13, color: T.slate, marginBottom: 12 }}>No stories yet. Check back soon.</Text>}
        {posts.slice(0, 5).map((p) => (
          <TouchableOpacity key={p.id} activeOpacity={0.8} onPress={() => onNavigate('Community')}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 }}>
            <Avatar initials={initialsOf(p.author?.name)} size={36} color={T.slate} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, color: T.charcoal }} numberOfLines={2}>
                <Text style={{ fontWeight: '600' }}>{p.author?.name}</Text> · {p.title}
              </Text>
            </View>
            <Text style={{ fontSize: 11, color: T.slate }}>{timeOf(p.published_at || p.created_at)}</Text>
          </Card>
          </TouchableOpacity>
        ))}

        <View style={{ backgroundColor: T.charcoal, borderRadius: 16, padding: 20, marginTop: 8 }}>
          <Text style={{ fontFamily: font.display, fontSize: 16, color: T.white, fontStyle: 'italic', fontWeight: '300', lineHeight: 24, marginBottom: 8 }}>
            "You are more than your record."
          </Text>
          <Text style={{ fontSize: 12, color: '#7A7A8A' }}>New Horizon · Daily Affirmation</Text>
        </View>
      </Animated.View>
    </ScrollView>
  );
}

// ─── CONNECT TAB ───────────────────────────────────────────────────────────────
function ConnectTab({ user, onMessage, onSafety, refreshKey }) {
  const [members, setMembers] = useState(null);
  const [liked, setLiked] = useState(new Set());
  const [stateFilter, setStateFilter] = useState('All');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [people, likes] = await Promise.all([api.community(stateFilter), api.likes()]);
      setMembers(people);
      setLiked(new Set(likes.filter((l) => l.user_a === user.id).map((l) => l.user_b)));
    } catch (e) {
      setMembers([]);
      showError('Could not load the community', e);
    }
  }, [stateFilter, user.id]);

  useEffect(() => { load(); }, [load, refreshKey]);

  const toggleLike = async (id) => {
    const was = liked.has(id);
    setLiked((prev) => { const n = new Set(prev); was ? n.delete(id) : n.add(id); return n; });
    try {
      if (was) await api.unlike(id); else await api.like(id);
    } catch (e) {
      setLiked((prev) => { const n = new Set(prev); was ? n.add(id) : n.delete(id); return n; });
      showError('That did not save', e);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: T.ivory }}>
      <View style={{ backgroundColor: T.white, paddingTop: T.statusBar + 8, paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: T.mist }}>
        <Text style={{ fontFamily: font.display, fontSize: 26, fontWeight: '300', color: T.charcoal }}>Connect</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
          {['All', 'CO', 'TX', 'GA', 'FL', 'NY', 'IL', 'CA'].map((s) => (
            <TouchableOpacity key={s} onPress={() => setStateFilter(s)}
              style={{ backgroundColor: stateFilter === s ? T.gold : T.ivory, paddingHorizontal: 16, paddingVertical: 7, borderRadius: 20, marginRight: 8, borderWidth: 1, borderColor: stateFilter === s ? T.gold : T.mist }}>
              <Text style={{ color: stateFilter === s ? T.white : T.slate, fontSize: 13, fontWeight: stateFilter === s ? '600' : '400' }}>
                {s === 'All' ? 'All States' : s}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {members === null ? <Loading /> : (
        <FlatList
          data={members}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: 16, paddingBottom: T.tabBar + 20 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={T.gold} />}
          ListEmptyComponent={<Empty text="No members to show here yet." />}
          renderItem={({ item: u }) => (
            <Card style={{ marginBottom: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                <Avatar initials={u.avatar || initialsOf(u.name)} size={46} online={u.online} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '600', fontSize: 16, color: T.charcoal }}>{u.name}</Text>
                  <Text style={{ fontSize: 12, color: T.slate }}>
                    {[u.age, u.state, u.online ? '🟢 Online' : null].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <MoreButton label={`Options for ${u.name}`} onPress={() => onSafety({ userId: u.id, name: u.name })} />
              </View>
              {u.bio ? <Text style={{ fontSize: 14, color: T.slate, lineHeight: 20, marginBottom: 12 }}>{u.bio}</Text> : null}
              {commonGroundText(user, u) ? (
                <Text style={{ fontSize: 12, color: T.success, fontWeight: '600', marginBottom: 10 }}>✦ {commonGroundText(user, u)}</Text>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                {(u.interests || []).map((tag) => <Badge key={tag} label={tag} />)}
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <GoldButton title="Message" onPress={() => onMessage({ id: u.id, name: u.name, avatar: u.avatar, online: u.online })} small />
                <TouchableOpacity onPress={() => toggleLike(u.id)} style={{ flex: 1, padding: 8, borderRadius: 10, borderWidth: 1, borderColor: liked.has(u.id) ? T.rose : T.mist, backgroundColor: liked.has(u.id) ? T.roseL : T.white, alignItems: 'center' }}>
                  <Text style={{ color: liked.has(u.id) ? T.rose : T.slate, fontSize: 14 }}>{liked.has(u.id) ? '♥ Liked' : '♡ Like'}</Text>
                </TouchableOpacity>
              </View>
            </Card>
          )}
        />
      )}
    </View>
  );
}

// ─── MESSAGES TAB ──────────────────────────────────────────────────────────────
function MessagesTab({ user, initialPeer, onSafety, onReport, refreshKey, onRead }) {
  const [activePeer, setActivePeer] = useState(initialPeer || null);
  const [conversations, setConversations] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef(null);
  const starters = useMemo(() => pickStarters(3), [activePeer?.id]);

  useEffect(() => { if (initialPeer) setActivePeer(initialPeer); }, [initialPeer]);

  const loadConversations = useCallback(() => {
    api.conversations().then(setConversations).catch(() => setConversations([]));
  }, []);

  useEffect(() => { if (!activePeer) loadConversations(); }, [activePeer, loadConversations, refreshKey]);

  // Poll the open conversation so new messages show up while it's on screen.
  useEffect(() => {
    if (!activePeer) return undefined;
    let alive = true;
    const load = () => api.thread(activePeer.id).then((m) => { if (alive) { setMessages(m); onRead(); } }).catch(() => {});
    setMessages([]);
    load();
    const timer = setInterval(load, MESSAGE_POLL_MS);
    return () => { alive = false; clearInterval(timer); };
  }, [activePeer, refreshKey, onRead]);

  const send = async (override) => {
    const text = (typeof override === 'string' ? override : input).trim();
    if (!text || sending) return;
    const problem = validateOutgoingMessage(text);
    if (problem) { Alert.alert('Your message was not sent', problem); return; }
    setSending(true);
    try {
      const msg = await api.send(activePeer.id, text);
      setMessages((prev) => [...prev, msg]);
      setInput('');
    } catch (e) {
      showError('Your message was not sent', e);
    } finally {
      setSending(false);
    }
  };

  const reportMessage = (m) => {
    if (m.sender_id === user.id) return;
    Alert.alert('Report this message?', m.content.slice(0, 120), [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Report', style: 'destructive', onPress: () => onReport({ type: 'message', id: m.id, userId: m.sender_id, name: activePeer.name }) },
    ]);
  };

  if (activePeer) return (
    <View style={{ flex: 1, backgroundColor: T.ivory }}>
      <View style={{ backgroundColor: T.white, paddingTop: T.statusBar + 8, paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: T.mist, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <TouchableOpacity onPress={() => setActivePeer(null)} accessibilityLabel="Back to conversations">
          <Text style={{ fontSize: 22, color: T.gold }}>←</Text>
        </TouchableOpacity>
        <Avatar initials={activePeer.avatar || initialsOf(activePeer.name)} size={36} online={activePeer.online} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '600', fontSize: 15 }}>{activePeer.name}</Text>
          {activePeer.online ? <Text style={{ fontSize: 12, color: T.success }}>● Online</Text> : null}
        </View>
        <MoreButton label={`Options for ${activePeer.name}`} onPress={() => onSafety({ userId: activePeer.id, name: activePeer.name, onBlocked: () => setActivePeer(null) })} />
      </View>

      <FlatList ref={scrollRef} data={messages} keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd()}
        ListEmptyComponent={
          <View>
            <Empty text={`Say hello to ${activePeer.name}. Be kind; members can report or block anyone.`} />
            <View style={{ marginTop: 20, gap: 8, alignItems: 'center' }}>
              <Text style={{ fontSize: 12, color: T.slate, fontWeight: '600' }}>Not sure what to say? Tap one to send it.</Text>
              {starters.map((q) => (
                <TouchableOpacity key={q} onPress={() => send(q)} disabled={sending} accessibilityRole="button"
                  style={{ borderWidth: 1, borderColor: T.gold + '60', backgroundColor: T.white, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, maxWidth: W * 0.85 }}>
                  <Text style={{ fontSize: 13, color: T.charcoal }}>{q}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        }
        renderItem={({ item: m }) => {
          const mine = m.sender_id === user.id;
          const scam = mine ? null : detectScam(m.content);
          return (
            <TouchableOpacity activeOpacity={1} onLongPress={() => reportMessage(m)} delayLongPress={400}
              style={{ flexDirection: 'row', justifyContent: mine ? 'flex-end' : 'flex-start', marginBottom: 6 }}>
              <View style={{ backgroundColor: mine ? T.gold : T.white, padding: 12, borderRadius: 18, borderBottomRightRadius: mine ? 4 : 18, borderBottomLeftRadius: mine ? 18 : 4, maxWidth: W * 0.7, borderWidth: mine ? 0 : 1, borderColor: T.mist }}>
                <Text style={{ color: mine ? T.white : T.charcoal, fontSize: 14, lineHeight: 20 }}>{m.content}</Text>
                <Text style={{ fontSize: 10, color: mine ? 'rgba(255,255,255,.7)' : T.slate, marginTop: 4, textAlign: 'right' }}>{clockOf(m.created_at)}</Text>
                {scam?.flagged ? (
                  <View style={{ marginTop: 8, backgroundColor: T.roseL, borderRadius: 10, padding: 8 }}>
                    <Text style={{ fontSize: 11, color: T.rose, lineHeight: 16 }}>⚠ {scam.reason} Long-press to report.</Text>
                  </View>
                ) : null}
              </View>
            </TouchableOpacity>
          );
        }}
      />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flexDirection: 'row', padding: 12, backgroundColor: T.white, borderTopWidth: 1, borderTopColor: T.mist, gap: 10, alignItems: 'flex-end' }}>
          <TextInput value={input} onChangeText={setInput} placeholder="Write a message..." multiline maxLength={MESSAGE_MAX} style={{ ...styles.input, flex: 1, maxHeight: 100 }} placeholderTextColor={T.slate} />
          <TouchableOpacity onPress={send} disabled={sending} accessibilityLabel="Send message" style={{ backgroundColor: T.gold, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', opacity: sending ? 0.6 : 1 }}>
            <Text style={{ color: T.white, fontSize: 16 }}>↑</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: T.ivory }}>
      <Header title="Messages" />
      {conversations === null ? <Loading /> : (
        <FlatList data={conversations} keyExtractor={(c) => c.id} contentContainerStyle={{ paddingBottom: T.tabBar + 20 }}
          ListEmptyComponent={<Empty text="No messages yet. Find someone on the Connect tab and say hello." />}
          renderItem={({ item: c }) => (
            <TouchableOpacity onPress={() => setActivePeer({ id: c.partner.id, name: c.partner.name, avatar: c.partner.avatar })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, backgroundColor: T.white, borderBottomWidth: 1, borderBottomColor: T.mist }}>
              <Avatar initials={c.partner.avatar || initialsOf(c.partner.name)} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '600', fontSize: 15, color: T.charcoal }}>{c.partner.name}</Text>
                <Text style={{ fontSize: 13, color: T.slate, marginTop: 2 }} numberOfLines={1}>{c.content}</Text>
              </View>
              {c.unread > 0 ? <Badge label={String(c.unread)} color={T.rose} /> : <Text style={{ color: T.gold, fontSize: 16 }}>›</Text>}
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

// ─── JOBS TAB ──────────────────────────────────────────────────────────────────
function JobsTab() {
  const [jobs, setJobs] = useState(null);
  const [saved, setSaved] = useState(new Set());
  const [applied, setApplied] = useState(new Set());
  const [applying, setApplying] = useState(false);
  const [selectedJob, setSelectedJob] = useState(null);
  const [intro, setIntro] = useState('');

  useEffect(() => {
    Promise.all([api.jobs(), api.savedJobs(), api.applications()])
      .then(([j, s, a]) => {
        setJobs(j);
        setSaved(new Set(s.map((x) => x.job_id)));
        setApplied(new Set(a.map((x) => x.job_id)));
      })
      .catch((e) => { setJobs([]); showError('Could not load jobs', e); });
  }, []);

  const toggleSave = async (id) => {
    const was = saved.has(id);
    setSaved((p) => { const n = new Set(p); was ? n.delete(id) : n.add(id); return n; });
    try {
      if (was) await api.unsaveJob(id); else await api.saveJob(id);
    } catch (e) {
      setSaved((p) => { const n = new Set(p); was ? n.add(id) : n.delete(id); return n; });
      showError('That did not save', e);
    }
  };

  const applyToJob = async (job) => {
    setApplying(true);
    try {
      await api.apply(job.id, intro);
      setApplied((prev) => new Set([...prev, job.id]));
      setSelectedJob(null);
      setIntro('');
      Alert.alert('Application sent', `Your application for ${job.title} at ${job.company} was sent.`);
    } catch (e) {
      showError('Your application was not sent', e);
    } finally {
      setApplying(false);
    }
  };

  if (jobs === null) return <Loading />;

  return (
    <View style={{ flex: 1, backgroundColor: T.ivory }}>
      <Modal visible={!!selectedJob} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSelectedJob(null)}>
        {selectedJob && (
          <SafeAreaView style={{ flex: 1, backgroundColor: T.white }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: T.mist }}>
              <Text style={{ fontFamily: font.display, fontSize: 22, fontWeight: '600' }}>Apply Now</Text>
              <TouchableOpacity onPress={() => setSelectedJob(null)} accessibilityLabel="Close"><Text style={{ fontSize: 22, color: T.slate }}>×</Text></TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
              <View style={{ backgroundColor: T.ivory, borderRadius: 12, padding: 16, flexDirection: 'row', gap: 12, marginBottom: 8 }}>
                <Text style={{ fontSize: 28 }}>{selectedJob.logo || '💼'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '600', fontSize: 16 }}>{selectedJob.title}</Text>
                  <Text style={{ color: T.slate, fontSize: 13 }}>{[selectedJob.company, selectedJob.wage].filter(Boolean).join(' · ')}</Text>
                </View>
              </View>
              <View>
                <Text style={{ fontSize: 13, fontWeight: '600', marginBottom: 6 }}>Brief introduction (optional)</Text>
                <TextInput value={intro} onChangeText={setIntro} placeholder="Why you're a great fit..." multiline maxLength={1000} style={{ ...styles.input, height: 120 }} placeholderTextColor={T.slate} textAlignVertical="top" />
              </View>
              <View style={{ backgroundColor: T.infoL, padding: 12, borderRadius: 10 }}>
                <Text style={{ fontSize: 12, color: T.info, lineHeight: 18 }}>ℹ Your application is sent with your New Horizon profile. Your offense category is not included.</Text>
              </View>
              <GoldButton title={applied.has(selectedJob.id) ? 'Already Applied ✓' : 'Submit Application'} onPress={() => applyToJob(selectedJob)} loading={applying} disabled={applied.has(selectedJob.id)} />
            </ScrollView>
          </SafeAreaView>
        )}
      </Modal>

      <Header title="Jobs" subtitle="Fair-chance employers first." />

      <FlatList data={jobs} keyExtractor={(j) => j.id} contentContainerStyle={{ padding: 16, paddingBottom: T.tabBar + 20 }}
        ListEmptyComponent={<Empty text="No open jobs right now. New listings are added often." />}
        renderItem={({ item: j }) => (
          <Card style={{ marginBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 10 }}>
              <View style={{ width: 44, height: 44, backgroundColor: T.ivory, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: T.mist }}>
                <Text style={{ fontSize: 22 }}>{j.logo || '💼'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={{ fontWeight: '700', fontSize: 15, color: T.charcoal }}>{j.title}</Text>
                  {j.felony_friendly && <Badge label="Fair chance ✓" color={T.success} />}
                  {applied.has(j.id) && <Badge label="✓ Applied" color={T.success} />}
                </View>
                <Text style={{ fontSize: 13, color: T.slate, marginTop: 2 }}>{[j.company, j.location].filter(Boolean).join(' · ')}</Text>
              </View>
            </View>
            {j.description ? <Text style={{ fontSize: 13, color: T.slate, lineHeight: 19, marginBottom: 12 }} numberOfLines={4}>{j.description}</Text> : null}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontWeight: '700', fontSize: 16, color: T.charcoal }}>{j.wage || ''}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity onPress={() => toggleSave(j.id)} accessibilityLabel={saved.has(j.id) ? 'Unsave job' : 'Save job'}
                  style={{ width: 36, height: 36, borderRadius: 8, borderWidth: 1, borderColor: saved.has(j.id) ? T.gold : T.mist, backgroundColor: saved.has(j.id) ? T.gold + '15' : T.white, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: saved.has(j.id) ? T.gold : T.slate }}>{saved.has(j.id) ? '★' : '☆'}</Text>
                </TouchableOpacity>
                <GoldButton title={applied.has(j.id) ? 'Applied ✓' : 'Apply'} onPress={() => !applied.has(j.id) && setSelectedJob(j)} small />
              </View>
            </View>
          </Card>
        )}
      />
    </View>
  );
}

// ─── NOTIFICATIONS TAB ─────────────────────────────────────────────────────────
function NotificationsTab({ onChanged }) {
  const [notifs, setNotifs] = useState(null);

  useEffect(() => { api.notifications().then(setNotifs).catch(() => setNotifs([])); }, []);

  const markRead = async (id) => {
    setNotifs((p) => p.map((n) => (n.id === id ? { ...n, read: true } : n)));
    await api.readNotification(id).catch(() => {});
    onChanged();
  };
  const markAllRead = async () => {
    setNotifs((p) => p.map((n) => ({ ...n, read: true })));
    await api.readAllNotifications().catch(() => {});
    onChanged();
  };
  const unread = (notifs || []).filter((n) => !n.read).length;

  const typeColors = { match: T.rose, message: T.info, job: T.success, resource: T.gold };
  const typeIcons = { match: '♥', message: '✉', job: '💼', resource: '📋', system: 'ℹ', security: '🔒', admin: '★' };

  return (
    <View style={{ flex: 1, backgroundColor: T.ivory }}>
      <Header
        title="Notifications"
        subtitle={unread > 0 ? `${unread} unread` : undefined}
        right={unread > 0 ? <TouchableOpacity onPress={markAllRead}><Text style={{ fontSize: 13, color: T.gold, fontWeight: '500' }}>Mark all read</Text></TouchableOpacity> : null}
      />
      {notifs === null ? <Loading /> : (
        <FlatList data={notifs} keyExtractor={(n) => n.id} contentContainerStyle={{ padding: 16, paddingBottom: T.tabBar + 20 }}
          ListEmptyComponent={<Empty text="You're all caught up." />}
          renderItem={({ item: n }) => (
            <TouchableOpacity onPress={() => !n.read && markRead(n.id)} activeOpacity={0.8}>
              <View style={{ backgroundColor: n.read ? T.white : T.gold + '08', borderRadius: 14, borderWidth: 1, borderColor: n.read ? T.mist : T.gold + '30', padding: 16, marginBottom: 10, flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: (typeColors[n.type] || T.gold) + '18', alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 18 }}>{typeIcons[n.type] || '🔔'}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '600', fontSize: 14, color: T.charcoal, marginBottom: 2 }}>{n.title}</Text>
                  {n.body ? <Text style={{ fontSize: 13, color: T.slate, lineHeight: 18 }}>{n.body}</Text> : null}
                  <Text style={{ fontSize: 11, color: T.slate, marginTop: 6 }}>{timeOf(n.created_at)}</Text>
                </View>
                {!n.read && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: T.gold, marginTop: 4 }} />}
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

// ─── COMMUNITY TAB (feed) ──────────────────────────────────────────────────────
// Ported from the weaker apps' Feed ("The Yard") and Community screens, wired
// to the real /api/posts routes instead of demo data.
function CommunityTab({ user, onSafety, onReport, refreshKey }) {
  const [posts, setPosts] = useState(null);
  const [filter, setFilter] = useState('All');
  const [liked, setLiked] = useState(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(null);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState({ title: '', content: '', category: 'Story' });
  const [posting, setPosting] = useState(false);

  const load = useCallback(async () => {
    try {
      setPosts(await api.feed(50));
    } catch (e) {
      setPosts((p) => p || []);
      showError('Could not load the community feed', e);
    }
  }, []);

  useEffect(() => { load(); }, [load, refreshKey]);

  const toggleLike = async (post) => {
    const was = liked.has(post.id);
    setLiked((s) => toggleSetMember(s, post.id));
    try {
      if (was) await api.unlikePost(post.id); else await api.likePost(post.id);
    } catch (e) {
      setLiked((s) => toggleSetMember(s, post.id));
      showError('That did not save', e);
    }
  };

  const openPost = async (post) => {
    setOpen(post);
    try {
      const full = await api.post(post.id);
      setOpen((cur) => (cur && cur.id === post.id ? full : cur));
    } catch {
      // Keep showing what the list already had.
    }
  };

  const submit = async () => {
    const problem = validatePost(draft);
    if (problem) { Alert.alert('Almost there', problem); return; }
    setPosting(true);
    try {
      const created = await api.createPost(draft);
      setComposing(false);
      setDraft({ title: '', content: '', category: 'Story' });
      if (created?.is_published) setPosts((p) => [created, ...(p || [])]);
      else Alert.alert('Thanks for sharing', 'Your post was sent. It will show in the feed once it is published.');
    } catch (e) {
      showError('Your post was not shared', e);
    } finally {
      setPosting(false);
    }
  };

  const postOptions = (post) => {
    const theirs = post.author?.id && post.author.id !== user.id;
    Alert.alert(post.title || 'Post', undefined, [
      { text: 'Report post', onPress: () => onReport({ type: 'post', id: post.id, userId: theirs ? post.author.id : null, name: post.author?.name }) },
      ...(theirs ? [{ text: `Block ${post.author.name || 'author'}`, style: 'destructive', onPress: () => onSafety({ userId: post.author.id, name: post.author.name, onBlocked: () => setOpen(null) }) }] : []),
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const shown = filterPosts(posts, filter);

  return (
    <View style={{ flex: 1, backgroundColor: T.ivory }}>
      <View style={{ backgroundColor: T.white, paddingTop: T.statusBar + 8, paddingHorizontal: 20, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: T.mist }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.display, fontSize: 26, fontWeight: '300', color: T.charcoal }}>Community</Text>
            <Text style={{ fontSize: 13, color: T.slate, marginTop: 2 }}>What members are sharing</Text>
          </View>
          <GoldButton title="Share" small onPress={() => setComposing(true)} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
          {FEED_FILTERS.map((c) => (
            <TouchableOpacity key={c} onPress={() => setFilter(c)} accessibilityRole="button" accessibilityState={{ selected: filter === c }}
              style={{ backgroundColor: filter === c ? T.gold : T.ivory, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, marginRight: 8, borderWidth: 1, borderColor: filter === c ? T.gold : T.mist }}>
              <Text style={{ color: filter === c ? T.white : T.slate, fontSize: 13, fontWeight: filter === c ? '600' : '400' }}>{c}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {posts === null ? <Loading /> : (
        <FlatList
          data={shown}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ padding: 16, paddingBottom: T.tabBar + 20 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={T.gold} />}
          ListEmptyComponent={<Empty text={filter === 'All' ? 'No stories yet. Be the first to share one.' : `No ${filter} posts yet.`} />}
          renderItem={({ item: p }) => {
            const isLiked = liked.has(p.id);
            return (
              <Card style={{ marginBottom: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                  <Avatar initials={initialsOf(p.author?.name)} size={40} color={T.charcoal} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '600', fontSize: 15, color: T.charcoal }}>{p.author?.name}</Text>
                    <Text style={{ fontSize: 12, color: T.slate }}>{timeOf(p.published_at || p.created_at)}</Text>
                  </View>
                  <Badge label={p.category || 'Story'} />
                  <MoreButton label="Post options" onPress={() => postOptions(p)} />
                </View>
                <TouchableOpacity activeOpacity={0.8} onPress={() => openPost(p)} accessibilityRole="button" accessibilityLabel={`Read ${p.title}`}>
                  <Text style={{ fontSize: 16, fontWeight: '600', color: T.charcoal, marginBottom: 6 }}>{p.img ? `${p.img} ` : ''}{p.title}</Text>
                  <Text style={{ fontSize: 14, color: T.slate, lineHeight: 21 }} numberOfLines={4}>{p.excerpt || p.content}</Text>
                </TouchableOpacity>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: T.mist, gap: 16 }}>
                  <Text style={{ fontSize: 13, color: isLiked ? T.rose : T.slate, fontWeight: '600' }}>{isLiked ? '♥' : '♡'} {likeCountOf(p, isLiked)}</Text>
                  <Text style={{ fontSize: 13, color: T.slate, fontWeight: '600' }}>💬 {p.comments || 0}</Text>
                  {p.readTime ? <Text style={{ fontSize: 12, color: T.slate }}>{p.readTime} read</Text> : null}
                  <View style={{ flex: 1 }} />
                  <TouchableOpacity onPress={() => toggleLike(p)} accessibilityRole="button" accessibilityLabel={isLiked ? 'Respect shown' : 'Show respect'} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Text style={{ fontSize: 13, color: isLiked ? T.rose : T.gold, fontWeight: '700' }}>{isLiked ? 'Respect shown' : 'Show respect'}</Text>
                  </TouchableOpacity>
                </View>
              </Card>
            );
          }}
        />
      )}

      <Modal visible={!!open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(null)}>
        {open && (
          <SafeAreaView style={{ flex: 1, backgroundColor: T.white }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: T.mist }}>
              <Badge label={open.category || 'Story'} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <MoreButton label="Post options" onPress={() => postOptions(open)} />
                <TouchableOpacity onPress={() => setOpen(null)} accessibilityLabel="Close"><Text style={{ fontSize: 22, color: T.slate }}>×</Text></TouchableOpacity>
              </View>
            </View>
            <ScrollView contentContainerStyle={{ padding: 20 }}>
              <Text style={{ fontFamily: font.display, fontSize: 24, fontWeight: '600', color: T.charcoal, marginBottom: 8 }}>{open.title}</Text>
              <Text style={{ fontSize: 13, color: T.slate, marginBottom: 18 }}>{[open.author?.name, timeOf(open.published_at || open.created_at)].filter(Boolean).join(' · ')}</Text>
              <Text style={{ fontSize: 15, color: T.charcoal, lineHeight: 24 }}>{open.content}</Text>
              <View style={{ marginTop: 24 }}>
                <GoldButton title={liked.has(open.id) ? 'Respect shown ♥' : 'Show respect'} outline={liked.has(open.id)} onPress={() => toggleLike(open)} />
              </View>
            </ScrollView>
          </SafeAreaView>
        )}
      </Modal>

      <Modal visible={composing} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setComposing(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: T.white }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: T.mist }}>
            <Text style={{ fontFamily: font.display, fontSize: 22, fontWeight: '600' }}>Share with the community</Text>
            <TouchableOpacity onPress={() => setComposing(false)} accessibilityLabel="Close"><Text style={{ fontSize: 22, color: T.slate }}>×</Text></TouchableOpacity>
          </View>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {POST_CATEGORIES.map((c) => (
                  <TouchableOpacity key={c} onPress={() => setDraft((d) => ({ ...d, category: c }))} accessibilityRole="radio" accessibilityState={{ selected: draft.category === c }}
                    style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: draft.category === c ? T.gold : T.mist, backgroundColor: draft.category === c ? T.gold + '15' : T.white }}>
                    <Text style={{ fontSize: 13, color: draft.category === c ? T.gold : T.slate, fontWeight: draft.category === c ? '600' : '400' }}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View>
                <Text style={{ fontSize: 13, fontWeight: '600', marginBottom: 6 }}>Title</Text>
                <TextInput value={draft.title} onChangeText={(v) => setDraft((d) => ({ ...d, title: v }))} maxLength={200} placeholder="A milestone, a tip, a question..." placeholderTextColor={T.slate} style={styles.input} />
              </View>
              <View>
                <Text style={{ fontSize: 13, fontWeight: '600', marginBottom: 6 }}>Your post</Text>
                <TextInput value={draft.content} onChangeText={(v) => setDraft((d) => ({ ...d, content: v }))} multiline maxLength={20000} placeholder="Share what's on your mind." placeholderTextColor={T.slate} style={{ ...styles.input, height: 160 }} textAlignVertical="top" />
              </View>
              <View style={{ backgroundColor: T.infoL, padding: 12, borderRadius: 10 }}>
                <Text style={{ fontSize: 12, color: T.info, lineHeight: 18 }}>ℹ Posts are public to members. Leave out details you want to keep private, like your case or where you live.</Text>
              </View>
              <GoldButton title="Share post" onPress={submit} loading={posting} />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

// ─── HELP TAB (resources + guide) ──────────────────────────────────────────────
// Ported from the weaker app's Resources and AI Assistant screens. The guide
// runs on the phone with no AI service or key: it matches a question to a
// topic and shows the right resources and app tabs.
function HelpTab({ onNavigate }) {
  const [question, setQuestion] = useState('');
  const [topic, setTopic] = useState(null);

  const ask = () => {
    if (!question.trim()) return;
    setTopic(detectTopic(question));
  };

  const match = topic ? categoryFor(topic) : null;
  const ordered = match ? [match, ...RESOURCE_CATEGORIES.filter((c) => c.key !== match.key)] : RESOURCE_CATEGORIES;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: T.ivory }} contentContainerStyle={{ paddingBottom: T.tabBar + 20 }} keyboardShouldPersistTaps="handled">
      <Header title="Find help" subtitle="Reentry resources, all in one place."
        right={<TouchableOpacity onPress={() => onNavigate('Home')} accessibilityLabel="Back to Home"><Text style={{ fontSize: 13, color: T.gold, fontWeight: '600' }}>Done</Text></TouchableOpacity>} />
      <View style={{ padding: 20 }}>
        <Card>
          <Text style={{ fontSize: 15, fontWeight: '600', color: T.charcoal, marginBottom: 8 }}>What do you need help with?</Text>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <TextInput value={question} onChangeText={setQuestion} onSubmitEditing={ask} returnKeyType="search" maxLength={300}
              placeholder="For example: finding a place to rent" placeholderTextColor={T.slate} style={{ ...styles.input, flex: 1 }} />
            <GoldButton title="Go" small onPress={ask} />
          </View>
          {topic ? (
            <View style={{ marginTop: 12, backgroundColor: T.gold + '10', borderRadius: 10, padding: 12 }}>
              {match ? (
                <>
                  <Text style={{ fontSize: 13, color: T.charcoal, fontWeight: '600', marginBottom: 4 }}>{match.emoji} {match.title}</Text>
                  <Text style={{ fontSize: 13, color: T.slate, lineHeight: 19 }}>{match.tip}</Text>
                  {match.tab ? (
                    <TouchableOpacity onPress={() => onNavigate(match.tab)} style={{ marginTop: 8 }} accessibilityRole="button">
                      <Text style={{ fontSize: 13, color: T.gold, fontWeight: '600' }}>Open {match.tab} ›</Text>
                    </TouchableOpacity>
                  ) : null}
                </>
              ) : (
                <Text style={{ fontSize: 13, color: T.slate, lineHeight: 19 }}>
                  We couldn’t match that to a topic. Browse the resources below, or ask the community in the Community tab.
                </Text>
              )}
            </View>
          ) : null}
        </Card>

        {ordered.map((cat) => (
          <View key={cat.key} style={{ marginTop: 12 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: T.gold, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 10 }}>{cat.emoji}  {cat.title}</Text>
            {cat.resources.filter((r) => isSafeResourceUrl(r.url)).map((r) => (
              <TouchableOpacity key={r.name} onPress={() => openLink(r.url)} activeOpacity={0.8} accessibilityRole="link" accessibilityLabel={`Open ${r.name}`}>
                <Card style={{ marginBottom: 10 }}>
                  <Text style={{ fontSize: 15, fontWeight: '600', color: T.charcoal, marginBottom: 4 }}>{r.name}</Text>
                  <Text style={{ fontSize: 13, color: T.slate, lineHeight: 18 }}>{r.description}</Text>
                  <Text style={{ fontSize: 12, color: T.gold, fontWeight: '600', marginTop: 8 }}>Open website ↗</Text>
                </Card>
              </TouchableOpacity>
            ))}
            {cat.tab ? (
              <TouchableOpacity onPress={() => onNavigate(cat.tab)} accessibilityRole="button">
                <Card style={{ marginBottom: 10, flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ flex: 1, fontSize: 14, color: T.charcoal }}>{cat.tip}</Text>
                  <Text style={{ color: T.gold, fontSize: 16, marginLeft: 8 }}>›</Text>
                </Card>
              </TouchableOpacity>
            ) : null}
          </View>
        ))}

        <Text style={{ fontSize: 11, color: T.slate, textAlign: 'center', marginTop: 12, lineHeight: 16 }}>
          These are outside websites. New Horizon doesn’t run them. If you’re in danger, call 911.
        </Text>
      </View>
    </ScrollView>
  );
}

// ─── PROFILE TAB ───────────────────────────────────────────────────────────────
function ProfileTab({ user, setUser, onLogout, onAccountDeleted, refreshKey, onNavigate }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ bio: '', state: '', interests: '' });
  const [saving, setSaving] = useState(false);
  const [blocked, setBlocked] = useState([]);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => { api.blocks().then(setBlocked).catch(() => setBlocked([])); }, [refreshKey]);

  const startEdit = () => {
    setForm({ bio: user?.bio || '', state: user?.state || '', interests: (user?.interests || []).join(', ') });
    setEditing(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const updated = await api.updateMe({
        bio: form.bio.trim(),
        state: form.state.trim().toUpperCase(),
        interests: form.interests.split(',').map((i) => i.trim()).filter(Boolean),
      });
      setUser(updated);
      setEditing(false);
    } catch (e) {
      showError('Your changes were not saved', e);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (key, value) => {
    const before = user[key];
    setUser({ ...user, [key]: value });
    try {
      setUser(await api.updateMe({ [key]: value }));
    } catch (e) {
      setUser({ ...user, [key]: before });
      showError('That setting was not saved', e);
    }
  };

  const unblock = async (b) => {
    try {
      await api.unblock(b.id);
      setBlocked((p) => p.filter((x) => x.id !== b.id));
    } catch (e) {
      showError('Could not unblock', e);
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      'Delete your account?',
      'Your profile, photos, messages, posts, saved jobs and applications are removed for good. This can’t be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await api.deleteAccount();
              await auth.signOut().catch(() => {});
              onAccountDeleted();
            } catch (e) {
              setDeleting(false);
              showError('Your account was not deleted', e);
            }
          },
        },
      ],
    );
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: T.ivory }} contentContainerStyle={{ paddingBottom: T.tabBar + 20 }}>
      <View style={{ backgroundColor: T.charcoal, paddingTop: T.statusBar + 16, paddingBottom: 32, paddingHorizontal: 20, alignItems: 'center' }}>
        <Avatar initials={user?.avatar || initialsOf(user?.name)} size={72} />
        <Text style={{ fontFamily: font.display, fontSize: 24, color: T.white, fontWeight: '300', marginTop: 12 }}>{user?.name}</Text>
        <Text style={{ fontSize: 13, color: '#9A9AAA', marginTop: 4 }}>{[user?.state, user?.email].filter(Boolean).join(' · ')}</Text>
      </View>

      <View style={{ padding: 20 }}>
        {editing ? (
          <Card>
            <Text style={{ fontFamily: font.display, fontSize: 20, fontWeight: '600', marginBottom: 16 }}>Edit Profile</Text>
            {[['Bio', 'bio', true, 500], ['State (two letters, like CO)', 'state', false, 5], ['Interests (comma separated)', 'interests', false, 300]].map(([lbl, key, multi, max]) => (
              <View key={key} style={{ marginBottom: 14 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', marginBottom: 6 }}>{lbl}</Text>
                <TextInput value={form[key]} onChangeText={(v) => setForm((p) => ({ ...p, [key]: v }))} multiline={multi} maxLength={max}
                  autoCapitalize={key === 'state' ? 'characters' : 'sentences'}
                  style={{ ...styles.input, height: multi ? 80 : 44 }} placeholderTextColor={T.slate} textAlignVertical={multi ? 'top' : 'center'} />
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <GoldButton title={saving ? 'Saving...' : 'Save Changes'} onPress={save} loading={saving} />
              <TouchableOpacity onPress={() => setEditing(false)} style={{ flex: 1, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: T.mist, alignItems: 'center' }}>
                <Text style={{ color: T.slate }}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </Card>
        ) : (
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ fontFamily: font.display, fontSize: 20, fontWeight: '600' }}>About Me</Text>
              <TouchableOpacity onPress={startEdit}><Text style={{ color: T.gold, fontSize: 14, fontWeight: '500' }}>Edit</Text></TouchableOpacity>
            </View>
            <Text style={{ fontSize: 14, color: T.slate, lineHeight: 20, marginBottom: 14 }}>{user?.bio || 'Add a bio to help others connect with you.'}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(user?.interests || []).map((i) => <Badge key={i} label={i} />)}
            </View>
          </Card>
        )}

        <Card style={{ marginTop: 4 }}>
          <Text style={{ fontFamily: font.display, fontSize: 20, fontWeight: '600', marginBottom: 16 }}>Privacy</Text>
          {[
            ['Show my profile in the community', 'public_profile'],
            ['Show my state on my profile', 'show_state'],
          ].map(([lbl, key]) => (
            <View key={key} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: T.mist }}>
              <Text style={{ fontSize: 14, color: T.charcoal, flex: 1, paddingRight: 12 }}>{lbl}</Text>
              <Switch value={user?.[key] !== false} onValueChange={(v) => toggle(key, v)} trackColor={{ false: T.mist, true: T.gold }} thumbColor={T.white} />
            </View>
          ))}
          <TouchableOpacity onPress={() => openLink(PRIVACY_URL)} style={{ paddingVertical: 12 }}>
            <Text style={{ fontSize: 14, color: T.gold, fontWeight: '500' }}>Privacy policy ›</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => openLink(TERMS_URL)} style={{ paddingVertical: 12 }}>
            <Text style={{ fontSize: 14, color: T.gold, fontWeight: '500' }}>Terms of use ›</Text>
          </TouchableOpacity>
        </Card>

        <Card>
          <Text style={{ fontFamily: font.display, fontSize: 20, fontWeight: '600', marginBottom: 8 }}>Notifications</Text>
          {[
            ['Push notifications on this phone', 'push_notifs'],
            ['Email me about messages and matches', 'email_notifs'],
          ].map(([lbl, key]) => (
            <View key={key} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: T.mist }}>
              <Text style={{ fontSize: 14, color: T.charcoal, flex: 1, paddingRight: 12 }}>{lbl}</Text>
              <Switch value={user?.[key] !== false} onValueChange={(v) => toggle(key, v)} trackColor={{ false: T.mist, true: T.gold }} thumbColor={T.white} />
            </View>
          ))}
        </Card>

        <TouchableOpacity onPress={() => onNavigate?.('Help')} activeOpacity={0.8} accessibilityRole="button">
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ fontSize: 22 }}>🧭</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: T.charcoal }}>Help & resources</Text>
              <Text style={{ fontSize: 12, color: T.slate, marginTop: 2 }}>Housing, jobs, legal aid and support lines</Text>
            </View>
            <Text style={{ color: T.gold, fontSize: 16 }}>›</Text>
          </Card>
        </TouchableOpacity>

        <Card>
          <Text style={{ fontFamily: font.display, fontSize: 20, fontWeight: '600', marginBottom: 8 }}>Blocked members</Text>
          {blocked.length === 0 ? (
            <Text style={{ fontSize: 13, color: T.slate }}>You haven't blocked anyone. Use ••• on a member to block or report them.</Text>
          ) : blocked.map((b) => (
            <View key={b.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: T.mist }}>
              <Text style={{ fontSize: 14, color: T.charcoal }}>{b.name}</Text>
              <TouchableOpacity onPress={() => unblock(b)}><Text style={{ color: T.gold, fontWeight: '600' }}>Unblock</Text></TouchableOpacity>
            </View>
          ))}
        </Card>

        <TouchableOpacity onPress={() => Alert.alert('Sign Out', 'Are you sure?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign Out', style: 'destructive', onPress: onLogout }])}
          style={{ marginTop: 8, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: T.rose, alignItems: 'center', backgroundColor: T.roseL }}>
          <Text style={{ color: T.rose, fontWeight: '600', fontSize: 15 }}>Sign Out</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={confirmDelete} disabled={deleting} style={{ marginTop: 20, padding: 12, alignItems: 'center' }} accessibilityRole="button">
          {deleting ? <ActivityIndicator color={T.rose} /> : <Text style={{ color: T.rose, fontSize: 14 }}>Delete account</Text>}
        </TouchableOpacity>
        {DELETE_INFO_URL ? (
          <TouchableOpacity onPress={() => openLink(DELETE_INFO_URL)} style={{ alignItems: 'center' }}>
            <Text style={{ color: T.slate, fontSize: 12 }}>What gets deleted</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </ScrollView>
  );
}

// ─── TAB BAR ───────────────────────────────────────────────────────────────────
const TABS = [
  { id: 'Home', icon: '⊞', label: 'Home' },
  { id: 'Connect', icon: '♡', label: 'Connect' },
  { id: 'Community', icon: '✦', label: 'Community' },
  { id: 'Messages', icon: '✉', label: 'Messages' },
  { id: 'Jobs', icon: '💼', label: 'Jobs' },
  { id: 'Profile', icon: '◯', label: 'Profile' },
];

function TabBar({ activeTab, setTab, unread = 0 }) {
  return (
    <View style={{ flexDirection: 'row', backgroundColor: T.white, borderTopWidth: 1, borderTopColor: T.mist, paddingBottom: Platform.OS === 'ios' ? 20 : 8, paddingTop: 10 }}>
      {TABS.map((t) => (
        <TouchableOpacity key={t.id} onPress={() => setTab(t.id)} accessibilityRole="tab" accessibilityState={{ selected: activeTab === t.id }} accessibilityLabel={t.label}
          style={{ flex: 1, alignItems: 'center', gap: 3, position: 'relative' }}>
          <Text style={{ fontSize: 20 }}>{t.icon}</Text>
          <Text style={{ fontSize: 10, color: activeTab === t.id ? T.gold : T.slate, fontWeight: activeTab === t.id ? '600' : '400' }}>{t.label}</Text>
          {t.id === 'Messages' && unread > 0 && (
            <View style={{ position: 'absolute', top: -2, right: '20%', backgroundColor: T.rose, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: T.white, fontSize: 9, fontWeight: '700' }}>{unread > 99 ? '99+' : unread}</Text>
            </View>
          )}
          {activeTab === t.id && <View style={{ position: 'absolute', bottom: -10, width: 4, height: 4, borderRadius: 2, backgroundColor: T.gold }} />}
        </TouchableOpacity>
      ))}
    </View>
  );
}

// ─── ROOT APP ──────────────────────────────────────────────────────────────────
export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState(null);
  const [tab, setTab] = useState('Home');
  const [chatPeer, setChatPeer] = useState(null);
  const [counts, setCounts] = useState({ messages: 0, notifications: 0 });
  const [reportTarget, setReportTarget] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const signOutLocally = useCallback(() => {
    auth.forget();
    setUser(null);
    setTab('Home');
    setChatPeer(null);
  }, []);

  useEffect(() => { signedOutHandler = signOutLocally; }, [signOutLocally]);

  const loadMe = useCallback(async () => {
    const me = await api.me();
    setUser(me);
    return me;
  }, []);

  const refreshCounts = useCallback(() => {
    Promise.all([api.unreadMessages(), api.notifications()])
      .then(([m, n]) => setCounts({ messages: m.count, notifications: n.filter((x) => !x.read).length }))
      .catch(() => {});
  }, []);

  // A member who signed in before stays signed in: the session cookie lives in
  // the phone's cookie store, so a JWT comes back if the session is still valid.
  useEffect(() => {
    (async () => {
      try {
        if (BACKEND_READY && (await auth.getToken())) await loadMe();
      } catch {
        // Fall through to the sign-in screen.
      } finally {
        setBooting(false);
      }
    })();
  }, [loadMe]);

  useEffect(() => {
    if (!user) return undefined;
    refreshCounts();
    const timer = setInterval(refreshCounts, 30_000);
    return () => clearInterval(timer);
  }, [user, refreshCounts]);

  const block = useCallback(async (userId, name, onBlocked) => {
    try {
      await api.block(userId);
      setRefreshKey((k) => k + 1);
      onBlocked?.();
      Alert.alert(`${name || 'Member'} is blocked`, 'You won’t see each other in the community, and neither of you can send messages. You can unblock them from your Profile.');
    } catch (e) {
      showError('Could not block this member', e);
    }
  }, []);

  // The ••• menu on a member: report or block.
  const openSafety = useCallback(({ userId, name, onBlocked }) => {
    Alert.alert(name || 'Member', undefined, [
      { text: 'Report', onPress: () => setReportTarget({ type: 'user', id: userId, userId, name }) },
      {
        text: 'Block',
        style: 'destructive',
        onPress: () => Alert.alert(`Block ${name || 'this member'}?`, 'They won’t be able to message you or see you in the community.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Block', style: 'destructive', onPress: () => block(userId, name, onBlocked) },
        ]),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [block]);

  const handleMessage = (peer) => { setChatPeer(peer); setTab('Messages'); };
  const handleLogout = async () => {
    await auth.signOut().catch(() => {});
    signOutLocally();
  };
  const handleDeleted = () => {
    signOutLocally();
    Alert.alert('Your account was deleted', 'Thank you for being part of New Horizon.');
  };

  const screens = useMemo(() => (user ? {
    Home: <HomeTab user={user} onNavigate={setTab} counts={counts} />,
    Connect: <ConnectTab user={user} onMessage={handleMessage} onSafety={openSafety} refreshKey={refreshKey} />,
    Messages: <MessagesTab user={user} initialPeer={chatPeer} onSafety={openSafety} onReport={setReportTarget} refreshKey={refreshKey} onRead={refreshCounts} />,
    Jobs: <JobsTab />,
    Notifications: <NotificationsTab onChanged={refreshCounts} />,
    Profile: <ProfileTab user={user} setUser={setUser} onLogout={handleLogout} onAccountDeleted={handleDeleted} refreshKey={refreshKey} onNavigate={setTab} />,
    Community: <CommunityTab user={user} onSafety={openSafety} onReport={setReportTarget} refreshKey={refreshKey} />,
    Help: <HelpTab onNavigate={setTab} />,
  } : {}), [user, counts, chatPeer, refreshKey, openSafety, refreshCounts]);

  if (booting) return <Loading />;
  if (!user) return <AuthScreen onSignedIn={loadMe} />;

  return (
    <View style={{ flex: 1 }}>
      <StatusBar barStyle="dark-content" backgroundColor={T.white} />
      <View style={{ flex: 1 }}>{screens[tab] || screens.Home}</View>
      <TabBar activeTab={tab} setTab={setTab} unread={counts.messages} />
      <ReportSheet target={reportTarget} onClose={() => setReportTarget(null)} onBlock={(id, name) => block(id, name)} />
    </View>
  );
}

// ─── STYLES ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  input: {
    backgroundColor: T.white,
    borderWidth: 1,
    borderColor: T.mist,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    fontSize: 14,
    color: T.charcoal,
  },
});
