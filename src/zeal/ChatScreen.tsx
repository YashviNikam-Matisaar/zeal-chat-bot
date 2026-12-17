import { useCallback, useRef, useState } from 'react'
import { Alert, FlatList, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { Bubble, GiftedChat, IMessage, disableMaintenanceNotice } from 'react-native-gifted-chat'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { deleteSession, getHistory, getSessions, Row, sendMessage } from './api'
import DataView from './DataView'

disableMaintenanceNotice()

type Message = IMessage & { rows?: Row[] }

const zeal = { _id: 2, name: 'Zeal' }
const me = { _id: 1 }
const newId = () => `${Date.now()}-${Math.random()}`
const errorText = (e: unknown) => e instanceof Error ? e.message : 'Something went wrong.'
const botMessage = (text: string, rows?: Row[]): Message =>
  ({ _id: newId(), text, rows, createdAt: new Date(), user: zeal })

export default function ChatScreen({ onLogout }: { onLogout: () => void }) {
  const insets = useSafeAreaInsets()
  const sessionId = useRef<string | undefined>(undefined)
  const chat = useRef(0) // changes when the person switches chats
  const [messages, setMessages] = useState<Message[]>([])
  const [isTyping, setIsTyping] = useState(false)
  const [sessions, setSessions] = useState<any[] | null>(null)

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
    setIsTyping(false)
    setSessions(null)
  }

  const openHistory = () => getSessions().then(setSessions).catch(e => Alert.alert(errorText(e)))

  const openSession = async (sid: string) => {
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
          else setSessions(list => list && list.filter(s => s.session_id !== sid))
        } catch (e) {
          Alert.alert(errorText(e))
        }
      },
    },
  ])

  const action = (label: string, onPress: () => void) => (
    <TouchableOpacity onPress={onPress} hitSlop={10}><Text style={styles.action}>{label}</Text></TouchableOpacity>
  )

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        {action('History', openHistory)}
        <Text style={styles.title}>Zeal ChatBot</Text>
        {action('New', () => reset())}
        {action('Logout', onLogout)}
      </View>

      <View style={{ flex: 1 }}>
        <GiftedChat
          messages={messages}
          onSend={onSend}
          isTyping={isTyping}
          user={me}
          keyboardAvoidingViewProps={{ keyboardVerticalOffset: insets.top + 56 }}
          renderCustomView={({ currentMessage }) => {
            const rows = (currentMessage as Message).rows
            return rows?.length ? <DataView rows={rows} /> : null
          }}
          isCustomViewBottom
          renderBubble={props => (
            <Bubble {...props}
              wrapperStyle={{ left: styles.left, right: styles.right }}
              textStyle={{ left: styles.text, right: styles.text }} />
          )}
        />
        {!messages.length && !isTyping && (
          <View style={styles.empty} pointerEvents="none">
            <Text style={styles.hero}>Ask <Text style={{ color: '#2563eb' }}>Zeal CRM</Text> Data</Text>
          </View>
        )}
      </View>

      <Modal visible={!!sessions} animationType="slide" onRequestClose={() => setSessions(null)}>
        <SafeAreaView style={styles.safe}>
          <View style={styles.header}>
            <Text style={styles.title}>History</Text>
            {action('Close', () => setSessions(null))}
          </View>
          <FlatList
            data={sessions ?? []}
            keyExtractor={s => s.session_id}
            ListEmptyComponent={<Text style={styles.item}>No chats yet.</Text>}
            renderItem={({ item }) => (
              <TouchableOpacity onPress={() => openSession(item.session_id)} onLongPress={() => remove(item.session_id)}>
                <Text style={styles.item}>{item.title || 'Conversation'}</Text>
              </TouchableOpacity>
            )}
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  header: { height: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: '#e2e8f0' },
  title: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  action: { color: '#2563eb', fontWeight: '600' },
  left: { backgroundColor: '#fff' },
  right: { backgroundColor: '#f4f4f4', borderWidth: 1, borderColor: '#e5e5e5' },
  text: { color: '#171717' },
  empty: { position: 'absolute', top: '35%', left: 0, right: 0, alignItems: 'center' },
  hero: { fontSize: 24, fontWeight: '700', color: '#0f172a' },
  item: { padding: 16, borderBottomWidth: 1, borderColor: '#f1f5f9', color: '#0f172a' },
})
