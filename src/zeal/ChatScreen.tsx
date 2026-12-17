import { useCallback, useRef, useState } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { GiftedChat, IMessage, disableMaintenanceNotice } from 'react-native-gifted-chat'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { sendMessage } from './api'

disableMaintenanceNotice()

const zeal = { _id: 2, name: 'Zeal' }
const botMessage = (text: string): IMessage =>
  ({ _id: `${Date.now()}-${Math.random()}`, text, createdAt: new Date(), user: zeal })

export default function ChatScreen({ onLogout }: { onLogout: () => void }) {
  const insets = useSafeAreaInsets()
  const sessionId = useRef<string | undefined>(undefined)
  const [isTyping, setIsTyping] = useState(false)
  const [messages, setMessages] = useState<IMessage[]>([botMessage('Hi, I am Zeal. How can I help?')])

  const onSend = useCallback(async (newMessages: IMessage[] = []) => {
    setMessages(previous => GiftedChat.append(previous, newMessages))
    setIsTyping(true)

    let text: string
    try {
      const result = await sendMessage(newMessages[0].text, sessionId.current)
      sessionId.current = result.sessionId
      text = result.reply || 'No reply text found. Check the CHAT RESPONSE log.'
    } catch (e) {
      text = e instanceof Error ? e.message : 'Something went wrong.'
    }

    setMessages(previous => GiftedChat.append(previous, [botMessage(text)]))
    setIsTyping(false)
  }, [])

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.title}>Zeal</Text>
        <TouchableOpacity onPress={onLogout} hitSlop={12}>
          <Text style={styles.logout}>Logout</Text>
        </TouchableOpacity>
      </View>
      <GiftedChat
        messages={messages}
        onSend={onSend}
        isTyping={isTyping}
        user={{ _id: 1 }}
        keyboardAvoidingViewProps={{ keyboardVerticalOffset: insets.top + 56 }}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  header: { height: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: '#E5E7EB' },
  title: { fontSize: 20, fontWeight: '700', color: '#111827' },
  logout: { color: '#596AF0', fontWeight: '600' },
})