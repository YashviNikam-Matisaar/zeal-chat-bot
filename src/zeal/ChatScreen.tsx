import { useCallback, useState } from 'react'
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { GiftedChat, IMessage, disableMaintenanceNotice } from 'react-native-gifted-chat'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'

disableMaintenanceNotice()

const zeal = { _id: 2, name: 'Zeal' }

export default function ChatScreen({ onLogout }: { onLogout: () => void }) {
  const insets = useSafeAreaInsets()
  const [messages, setMessages] = useState<IMessage[]>([
    { _id: 1, text: 'Hi, I am Zeal. How can I help?', createdAt: new Date(), user: zeal },
  ])

  const onSend = useCallback((newMessages: IMessage[] = []) => {
    setMessages(previous => GiftedChat.append(previous, newMessages))
    // Dummy reply. The Zeal backend call will go here.
    setTimeout(() => {
      setMessages(previous => GiftedChat.append(previous, [
        { _id: Date.now(), text: `You said: ${newMessages[0].text}`, createdAt: new Date(), user: zeal },
      ]))
    }, 800)
  }, [])

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.title}>Zeal</Text>
        <TouchableOpacity onPress={onLogout} hitSlop={12}>
          <Text style={styles.logout}>Logout</Text>
        </TouchableOpacity>
      </View>
      <GiftedChat messages={messages} onSend={onSend} user={{ _id: 1 }}
        keyboardAvoidingViewProps={{ keyboardVerticalOffset: insets.top + 56 }} />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  header: { height: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: '#E5E7EB' },
  title: { fontSize: 20, fontWeight: '700', color: '#111827' },
  logout: { color: '#596AF0', fontWeight: '600' },
})
