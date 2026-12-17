import { useCallback, useState } from 'react'
import { View } from 'react-native'
import { GiftedChat, IMessage, disableMaintenanceNotice } from 'react-native-gifted-chat'

disableMaintenanceNotice() // put this below all the imports

export default function ChatScreen() {
  const [messages, setMessages] = useState<IMessage[]>([
    {
      _id: 1,
      text: 'Hi, I am Zeal. How can I help?',
      createdAt: new Date(),
      user: { _id: 2, name: 'Zeal' },
    },
  ])

  const onSend = useCallback((newMessages: IMessage[] = []) => {
    setMessages(previous => GiftedChat.append(previous, newMessages))

    // Dummy reply. The Zeal backend call will go here.
    setTimeout(() => {
      setMessages(previous =>
        GiftedChat.append(previous, [{
          _id: Date.now(),
          text: `You said: ${newMessages[0].text}`,
          createdAt: new Date(),
          user: { _id: 2, name: 'Zeal' },
        }])
      )
    }, 800)
  }, [])

  return (
    <View style={{ flex: 1, backgroundColor: '#fff', paddingTop: 40 }}>
      <GiftedChat messages={messages} onSend={onSend} user={{ _id: 1 }} />
    </View>
  )
}