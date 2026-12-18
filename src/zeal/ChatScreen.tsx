import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Keyboard,
  Alert,
  FlatList,
  Modal,
  StyleSheet,
  StatusBar,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native'
import { Bubble, MessageText, GiftedChat, IMessage, disableMaintenanceNotice } from 'react-native-gifted-chat'
import * as SecureStore from 'expo-secure-store'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { deleteSession, getHistory, getSessions, loadPipelineOptions, renameSession, sendMessage, setSelectedPipelineId } from './api'
import type { PipelineOption, Row } from './api'
import DataView from './DataView'
import Markdown from './Markdown'

disableMaintenanceNotice()

type Message = IMessage & { rows?: Row[] }
type ChatSession = { session_id: string; title?: string | null }
type Profile = { name: string; role: string }

const zeal = { _id: 2, name: 'Zeal' }
const me = { _id: 1 }
const newId = () => `${Date.now()}-${Math.random()}`
const errorText = (e: unknown) => e instanceof Error ? e.message : 'Something went wrong.'
const localTitleKey = (sid: string) => `zeal.chat-title.${encodeURIComponent(sid)}`
const botMessage = (text: string, rows?: Row[]): Message =>
  ({ _id: newId(), text, rows, createdAt: new Date(), user: zeal })

export default function ChatScreen({ session, onLogout }: { session: Profile; onLogout: () => void }) {
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const sessionId = useRef<string | undefined>(undefined)
  const chat = useRef(0) // changes when the person switches chats
  const [messages, setMessages] = useState<Message[]>([])
  const [isTyping, setIsTyping] = useState(false)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true))
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false))
    return () => { show.remove(); hide.remove() }
  }, [])
  const [inputText, setInputText] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [loadingSessions, setLoadingSessions] = useState(false)
  const [renameId, setRenameId] = useState<string | null>(null)
  const [renameText, setRenameText] = useState('')
  const [pipelines, setPipelines] = useState<PipelineOption[]>([])
  const [selectedPipeline, setSelectedPipeline] = useState<PipelineOption | null>(null)
  const [activePipelineId, setActivePipelineId] = useState<string | null>(null)
  const [pipelineLoading, setPipelineLoading] = useState(true)
  const [pipelineError, setPipelineError] = useState<string | null>(null)
  const [pipelinePickerOpen, setPipelinePickerOpen] = useState(false)

  useEffect(() => {
    let mounted = true
    loadPipelineOptions().then(result => {
      if (!mounted) return
      setPipelines(result.options)
      setSelectedPipeline(result.selected)
      setActivePipelineId(result.activeId)
    }).catch(error => {
      if (!mounted) return
      const message = errorText(error)
      if (__DEV__) console.warn('[ZealPipeline] loading failed', message)
      setPipelineError(message)
    }).finally(() => {
      if (mounted) setPipelineLoading(false)
    })
    return () => { mounted = false }
  }, [])

  const openPipelinePicker = () => {
    if (pipelines.length) {
      setPipelinePickerOpen(true)
      return
    }
    const detail = pipelineError ? `\n\n${pipelineError}` : ''
    Alert.alert('Pipelines unavailable', `Messages will continue using your default pipeline.${detail}`)
  }

  const choosePipeline = async (pipeline: PipelineOption) => {
    try {
      await setSelectedPipelineId(pipeline.id)
      setSelectedPipeline(pipeline)
      setActivePipelineId(pipeline.id)
      setPipelinePickerOpen(false)
    } catch (error) {
      Alert.alert('Could not save pipeline', errorText(error))
    }
  }

  const onSend = useCallback(async (newMessages: Message[] = []) => {
    const current = chat.current
    setMessages(previous => GiftedChat.append(previous, newMessages))
    setIsTyping(true)
    let reply: Message
    try {
      const result = await sendMessage(newMessages[0].text, sessionId.current)
      if (current !== chat.current) return
      sessionId.current = result.sessionId
      reply = botMessage(result.reply, result.rows)
    } catch (e) {
      if (current !== chat.current) return
      reply = botMessage(errorText(e))
    }
    setMessages(previous => GiftedChat.append(previous, [reply]))
    setIsTyping(false)
  }, [])

  const reset = (sid?: string) => {
    chat.current += 1
    sessionId.current = sid
    setMessages([])
    setInputText('')
    setIsTyping(false)
  }

  const openDrawer = async () => {
    setDrawerOpen(true)
    setLoadingSessions(true)
    try {
      const remoteSessions: ChatSession[] = await getSessions()
      const titledSessions = await Promise.all(remoteSessions.map(async session => ({
        ...session,
        title: session.title,
      })))
      setSessions(titledSessions)
    } catch (e) {
      Alert.alert(errorText(e))
    } finally {
      setLoadingSessions(false)
    }
  }

  const openSession = async (sid: string) => {
    setDrawerOpen(false)
    reset(sid)
    const current = chat.current
    try {
      const history = await getHistory(sid)
      if (current !== chat.current) return
      setMessages(history.map((m): Message => ({
        _id: m.msg_id ?? newId(),
        text: m.content ?? '',
        rows: Array.isArray(m.meta?.data) ? m.meta.data : m.meta?.rows,
        createdAt: new Date(m.created_at ?? m.ts ?? Date.now()),
        user: m.role === 'user' ? me : zeal,
      })).reverse())
    } catch (e) {
      Alert.alert(errorText(e))
    }
  }

  const remove = (sid: string) => Alert.alert('Delete chat?', 'This cannot be undone.', [
    { text: 'Cancel' },
    {
      text: 'Delete',
      style: 'destructive',
      onPress: async () => {
        try {
          await deleteSession(sid)
          if (sid === sessionId.current) reset()
          await SecureStore.deleteItemAsync(localTitleKey(sid)).catch(() => undefined)
          setSessions(list => list.filter(s => s.session_id !== sid))
        } catch (e) {
          Alert.alert(errorText(e))
        }
      },
    },
  ])

  const chatOptions = (session: ChatSession) => Alert.alert(session.title || 'Conversation', undefined, [
    { text: 'Rename', onPress: () => { setRenameText(session.title || ''); setRenameId(session.session_id) } },
    { text: 'Delete', style: 'destructive', onPress: () => remove(session.session_id) },
    { text: 'Cancel', style: 'cancel' },
  ])

  const saveRename = async () => {
    if (!renameId) return
    const title = renameText.trim()
    if (!title) return Alert.alert('Enter a chat name', 'The name cannot be empty.')
    try {
      await renameSession(renameId, title)
      await SecureStore.deleteItemAsync(localTitleKey(renameId))
      setSessions(list => list.map(session => session.session_id === renameId ? { ...session, title } : session))
      setRenameId(null)
    } catch (e) {
      Alert.alert('Could not save chat name', errorText(e))
    }
  }

  const startNewChat = () => {
    reset()
    setDrawerOpen(false)
  }

  return (
    <View style={styles.safe}>
      <SafeAreaView style={styles.headerSafe} edges={['top']}>
        <StatusBar barStyle="light-content" backgroundColor="#40559d" />
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerIcon} onPress={openDrawer} accessibilityLabel="Open chat history">
            <Text style={styles.menuIcon}>☰</Text>
          </TouchableOpacity>
          <View style={styles.brand}>
            <Text style={styles.brandMark}>✦</Text>
            <Text style={styles.title}>ZealChatBot</Text>
          </View>
          <TouchableOpacity
            style={styles.pipelineChip}
            onPress={openPipelinePicker}
            accessibilityLabel={`Select pipeline${selectedPipeline ? `, current ${selectedPipeline.name}` : ''}`}
          >
            <Text style={styles.pipelineLabel} numberOfLines={1}>
              {selectedPipeline?.name ?? (pipelineLoading ? 'Loading…' : activePipelineId ? 'Pipeline' : 'Select pipeline')}
            </Text>
            <Text style={styles.pipelineChevron}>⌄</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <SafeAreaView style={styles.chatArea} edges={['bottom']}>
        <GiftedChat
          messages={messages}
          onSend={onSend}
          isTyping={isTyping}
          user={me}
          keyboardAvoidingViewProps={{ keyboardVerticalOffset: insets.top + 56 }}
          renderInputToolbar={() => (
            <View style={styles.inputArea}>
              <View style={styles.composerPill}>
                <View style={styles.composerField}>
                  <TextInput
                    value={inputText}
                    onChangeText={setInputText}
                    placeholder="Ask Zeal AI anything..."
                    placeholderTextColor="#858b98"
                    maxLength={2000}
                    multiline
                    style={styles.composerText}
                    accessibilityLabel="Ask Zeal AI anything"
                  />
                </View>
                <Text style={styles.counter}>{inputText.length}/2000</Text>
                <TouchableOpacity
                  style={styles.sendWrap}
                  onPress={() => {
                    const text = inputText.trim()
                    if (!text || isTyping) return
                    setInputText('')
                    void onSend([{ _id: newId(), text, createdAt: new Date(), user: me }])
                  }}
                  disabled={!inputText.trim() || isTyping}
                  accessibilityLabel="Send message"
                >
                  <View style={[styles.sendButton, !inputText.trim() && styles.sendButtonIdle]}>
                    <Text style={styles.sendIcon}>➤</Text>
                  </View>
                </TouchableOpacity>
              </View>
              <Text style={styles.disclaimer}>ZealChatBot can make mistakes. Check important info.</Text>
            </View>
          )}
          renderAvatar={props => props.currentMessage?.user?._id === 2 ? (
            <View style={styles.botAvatar}><Text style={styles.botAvatarMark}>✦</Text></View>
          ) : null}
          renderCustomView={({ currentMessage }) => {
            const rows = (currentMessage as Message).rows
            return rows?.length ? <DataView rows={rows} /> : null
          }}
          isCustomViewBottom
          renderMessageText={props => props.position === 'left'
            ? <Markdown text={props.currentMessage?.text ?? ''} />
            : <MessageText {...props} />}
          renderBubble={props => (
            <Bubble {...props}
              wrapperStyle={{ left: styles.left, right: styles.right }}
              textStyle={{ left: styles.leftText, right: styles.rightText }} />
          )}
        />
        {!messages.length && !isTyping && !keyboardOpen && !inputText && (
          <View style={styles.empty} pointerEvents="none">
            <View style={styles.sparkleCircle}><Text style={styles.emptySparkle}>✦</Text></View>
            <Text style={styles.hero}>Ask Zeal AI anything</Text>
            <Text style={styles.emptyHint}>Your CRM data, leads, and reports — all in one chat.</Text>
          </View>
        )}
      </SafeAreaView>

      <Modal visible={drawerOpen} transparent animationType="slide" onRequestClose={() => setDrawerOpen(false)}>
        <View style={styles.drawerOverlay}>
          <TouchableOpacity style={styles.scrim} activeOpacity={1} onPress={() => setDrawerOpen(false)} />
          <SafeAreaView style={[styles.drawer, { width: Math.min(width * 0.86, 340) }]} edges={['top', 'bottom']}>
            <View style={styles.drawerTop}>
              <View style={styles.drawerBrand}>
                <View style={styles.drawerLogo}><Text style={styles.drawerLogoText}>✦</Text></View>
                <Text style={styles.drawerTitle}>ZealChatBot</Text>
              </View>
              <TouchableOpacity onPress={() => setDrawerOpen(false)} style={styles.closeButton} accessibilityLabel="Close menu">
                <Text style={styles.closeText}>×</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.newChatRow} onPress={startNewChat}>
              <Text style={styles.newChatGlyph}>＋</Text>
              <Text style={styles.newChatLabel}>New chat</Text>
            </TouchableOpacity>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Chats</Text>
            </View>

            {loadingSessions && sessions.length === 0 ? (
              <View style={styles.loading}><ActivityIndicator color="#3658c8" /><Text style={styles.loadingLabel}>Loading chats…</Text></View>
            ) : (
              <FlatList
                data={sessions}
                keyExtractor={item => item.session_id}
                keyboardShouldPersistTaps="handled"
                ListEmptyComponent={<Text style={styles.emptyList}>Your recent chats will appear here.</Text>}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[styles.chatItem, item.session_id === sessionId.current && styles.chatItemActive]}
                    onPress={() => openSession(item.session_id)}
                    onLongPress={() => chatOptions(item)}
                  >
                    <Text style={styles.chatGlyph}>▱</Text>
                    <Text numberOfLines={1} style={[styles.chatLabel, item.session_id === sessionId.current && styles.chatLabelActive]}>
                      {item.title || 'New conversation'}
                    </Text>
                  </TouchableOpacity>
                )}
              />
            )}

            <View style={styles.profileRow}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{session.name.trim().slice(0, 1).toUpperCase() || 'U'}</Text></View>
              <View style={styles.profileText}>
                <Text numberOfLines={1} style={styles.profileName}>{session.name || 'Account'}</Text>
                <Text numberOfLines={1} style={styles.profileAction}>{session.role || 'Team member'}</Text>
              </View>
              <TouchableOpacity style={styles.settingsButton} onPress={() => Alert.alert('Settings', 'Settings will be available here soon.', [
                { text: 'Log out', style: 'destructive', onPress: onLogout },
                { text: 'Close', style: 'cancel' },
              ])} accessibilityLabel="Settings">
                <Text style={styles.settingsGlyph}>⚙</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </View>
      </Modal>

      <Modal visible={pipelinePickerOpen} transparent animationType="slide" onRequestClose={() => setPipelinePickerOpen(false)}>
        <View style={styles.pipelineOverlay}>
          <TouchableOpacity style={styles.pipelineScrim} activeOpacity={1} onPress={() => setPipelinePickerOpen(false)} />
          <SafeAreaView style={styles.pipelineSheet} edges={['bottom']}>
            <View style={styles.pipelineSheetHeader}>
              <View>
                <Text style={styles.pipelineSheetTitle}>Choose pipeline</Text>
                <Text style={styles.pipelineSheetHint}>CRM answers will use this pipeline.</Text>
              </View>
              <TouchableOpacity style={styles.pipelineClose} onPress={() => setPipelinePickerOpen(false)} accessibilityLabel="Close pipeline selector">
                <Text style={styles.pipelineCloseText}>×</Text>
              </TouchableOpacity>
            </View>
            {pipelines.map(pipeline => (
              <TouchableOpacity
                key={pipeline.id}
                style={[styles.pipelineOption, selectedPipeline?.id === pipeline.id && styles.pipelineOptionSelected]}
                onPress={() => void choosePipeline(pipeline)}
              >
                <View style={styles.pipelineOptionText}>
                  <Text numberOfLines={1} style={[styles.pipelineOptionName, selectedPipeline?.id === pipeline.id && styles.pipelineOptionNameSelected]}>
                    {pipeline.name}
                  </Text>
                  {pipeline.isDefault && <Text style={styles.pipelineDefault}>Default</Text>}
                </View>
                {selectedPipeline?.id === pipeline.id && <Text style={styles.pipelineCheck}>✓</Text>}
              </TouchableOpacity>
            ))}
            <Text style={styles.pipelineFootnote}>Your choice is saved on this device, like on web.</Text>
          </SafeAreaView>
        </View>
      </Modal>

      <Modal visible={renameId !== null} transparent animationType="fade" onRequestClose={() => setRenameId(null)}>
        <View style={styles.renameOverlay}>
          <View style={styles.renameCard}>
            <Text style={styles.renameHeading}>Rename chat</Text>
            <TextInput
              value={renameText}
              onChangeText={setRenameText}
              placeholder="Chat name"
              placeholderTextColor="#9aa3b2"
              maxLength={80}
              autoFocus
              selectTextOnFocus
              returnKeyType="done"
              onSubmitEditing={saveRename}
              style={styles.renameInput}
            />
            <View style={styles.renameActions}>
              <TouchableOpacity style={styles.renameCancel} onPress={() => setRenameId(null)}>
                <Text style={styles.renameCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.renameSave} onPress={saveRename}>
                <Text style={styles.renameSaveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </View>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  headerSafe: { backgroundColor: '#40559d' },
  header: { height: 56, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: '#40559d' },
  headerIcon: { height: 40, width: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  menuIcon: { color: '#fff', fontSize: 21 },
  brand: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 7 },
  brandMark: { color: '#b9c9ff', fontSize: 21 },
  title: { fontSize: 16, fontWeight: '700', color: '#fff' },
  pipelineChip: { maxWidth: 142, minHeight: 34, paddingLeft: 10, paddingRight: 8, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.16)', flexDirection: 'row', alignItems: 'center', gap: 5 },
  pipelineLabel: { flexShrink: 1, color: '#fff', fontSize: 11, fontWeight: '600' },
  pipelineChevron: { color: '#dbe4ff', fontSize: 15, marginTop: -3 },
  chatArea: { flex: 1, backgroundColor: '#fff' },
  left: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#edf0f5', borderBottomLeftRadius: 5, paddingHorizontal: 13, paddingVertical: 8 },
  right: { backgroundColor: '#285fe4', borderBottomRightRadius: 5, paddingHorizontal: 15, paddingVertical: 9 },
  leftText: { color: '#222936', fontSize: 15, lineHeight: 21 },
  rightText: { color: '#fff', fontSize: 15, lineHeight: 21 },
  botAvatar: { width: 32, height: 32, borderRadius: 9, backgroundColor: '#405fe0', alignItems: 'center', justifyContent: 'center' },
  botAvatarMark: { color: '#ffd46c', fontSize: 17 },
  inputArea: { backgroundColor: '#fff', paddingTop: 9, paddingBottom: 4, paddingHorizontal: 12 },
  composerPill: { minHeight: 54, borderRadius: 28, borderWidth: 1, borderColor: '#dfe3eb', backgroundColor: '#fff', flexDirection: 'row', alignItems: 'flex-end', paddingLeft: 16, paddingRight: 7, shadowColor: '#293753', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  composerField: { flex: 1, minHeight: 44, justifyContent: 'center' },
  composerText: { minHeight: 40, maxHeight: 120, color: '#283142', fontSize: 15, lineHeight: 20, paddingTop: 10, paddingBottom: 10, textAlignVertical: 'top' },
  counter: { color: '#969eae', fontSize: 11, paddingHorizontal: 7 },
  sendWrap: { height: 40, width: 40, alignItems: 'center', justifyContent: 'center' },
  sendButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#405fe0' },
  sendButtonIdle: { backgroundColor: '#c9cfdb' },
  sendIcon: { color: '#fff', fontSize: 17, marginLeft: -1, marginTop: -1 },
  disclaimer: { textAlign: 'center', color: '#8b92a0', fontSize: 11, marginTop: 6, marginBottom: 1 },
  empty: { position: 'absolute', top: '34%', left: 24, right: 24, alignItems: 'center' },
  sparkleCircle: { width: 50, height: 50, borderRadius: 16, backgroundColor: '#eef2ff', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptySparkle: { fontSize: 27, color: '#3658c8' },
  hero: { fontSize: 22, fontWeight: '700', color: '#172033', textAlign: 'center' },
  emptyHint: { marginTop: 9, fontSize: 14, color: '#778198', textAlign: 'center', lineHeight: 20 },
  drawerOverlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(15,23,42,0.35)' },
  scrim: { ...StyleSheet.absoluteFillObject },
  drawer: { flex: 1, backgroundColor: '#fcfcfe', borderRightWidth: 1, borderColor: '#e7eaf1', paddingHorizontal: 14 },
  drawerTop: { height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  drawerBrand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  drawerLogo: { width: 31, height: 31, borderRadius: 10, backgroundColor: '#3658c8', alignItems: 'center', justifyContent: 'center' },
  drawerLogoText: { color: '#fff', fontSize: 18 },
  drawerTitle: { color: '#172033', fontWeight: '700', fontSize: 16 },
  closeButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#f0f2f7' },
  closeText: { fontSize: 23, color: '#647084', lineHeight: 26 },
  newChatRow: { height: 46, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', borderRadius: 12, backgroundColor: '#f2f4fa', marginBottom: 22 },
  newChatGlyph: { color: '#3658c8', fontSize: 23, marginRight: 11 },
  newChatLabel: { color: '#172033', fontSize: 15, fontWeight: '600' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, marginBottom: 8 },
  sectionTitle: { color: '#778198', fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  loadingLabel: { color: '#778198', fontSize: 13 },
  emptyList: { color: '#8992a4', fontSize: 13, lineHeight: 19, paddingHorizontal: 8, paddingTop: 10 },
  chatItem: { minHeight: 42, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9, borderRadius: 10, marginBottom: 3 },
  chatItemActive: { backgroundColor: '#edf2ff' },
  chatGlyph: { fontSize: 18, color: '#7d879a', width: 25 },
  chatLabel: { flex: 1, fontSize: 14, color: '#343d4d' },
  chatLabelActive: { color: '#285edb', fontWeight: '600' },
  renameOverlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(15,23,42,0.45)' },
  renameCard: { padding: 20, borderRadius: 18, backgroundColor: '#fff' },
  renameHeading: { color: '#172033', fontSize: 18, fontWeight: '700', marginBottom: 14 },
  renameInput: { minHeight: 48, borderWidth: 1, borderColor: '#dce2ee', borderRadius: 11, paddingHorizontal: 12, color: '#172033', fontSize: 15 },
  renameActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18 },
  renameCancel: { minHeight: 42, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 10, backgroundColor: '#f1f3f8' },
  renameCancelText: { color: '#475569', fontWeight: '600' },
  renameSave: { minHeight: 42, paddingHorizontal: 18, justifyContent: 'center', borderRadius: 10, backgroundColor: '#3658c8' },
  renameSaveText: { color: '#fff', fontWeight: '600' },
  profileRow: { minHeight: 70, borderTopWidth: 1, borderColor: '#e8ebf1', flexDirection: 'row', alignItems: 'center', marginTop: 'auto', paddingTop: 9, paddingBottom: 2 },
  avatar: { width: 37, height: 37, borderRadius: 20, backgroundColor: '#33498f', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  avatarText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  profileText: { flex: 1 },
  profileName: { color: '#202b3b', fontWeight: '600', fontSize: 13 },
  profileAction: { color: '#8992a4', fontSize: 11, marginTop: 3 },
  settingsButton: { height: 40, width: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f3f8' },
  settingsGlyph: { color: '#697387', fontSize: 20 },
  pipelineOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.38)' },
  pipelineScrim: { ...StyleSheet.absoluteFillObject },
  pipelineSheet: { maxHeight: '72%', backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 19, paddingTop: 19 },
  pipelineSheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 13, borderBottomWidth: 1, borderColor: '#edf0f5', marginBottom: 8 },
  pipelineSheetTitle: { color: '#172033', fontSize: 18, fontWeight: '700' },
  pipelineSheetHint: { color: '#7c8799', fontSize: 12, marginTop: 4 },
  pipelineClose: { height: 34, width: 34, borderRadius: 10, backgroundColor: '#f1f3f8', alignItems: 'center', justifyContent: 'center' },
  pipelineCloseText: { fontSize: 23, color: '#647084', lineHeight: 26 },
  pipelineOption: { minHeight: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11, borderRadius: 12, marginTop: 4 },
  pipelineOptionSelected: { backgroundColor: '#edf2ff' },
  pipelineOptionText: { flex: 1 },
  pipelineOptionName: { color: '#343d4d', fontSize: 14, fontWeight: '500' },
  pipelineOptionNameSelected: { color: '#285edb', fontWeight: '700' },
  pipelineDefault: { color: '#8791a2', fontSize: 11, marginTop: 2 },
  pipelineCheck: { color: '#3658c8', fontSize: 18, fontWeight: '700', paddingHorizontal: 5 },
  pipelineFootnote: { color: '#8992a4', fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 12, marginBottom: 10 }
})
