import { useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { restore, logout, onSessionExpired, Session } from './auth'
import LoginScreen from './LoginScreen'
import ChatScreen from './ChatScreen'

export default function Root() {
  // undefined = still checking storage
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    onSessionExpired(() => setSession(null))
    restore().then(setSession).catch(() => setSession(null))
  }, [])

  if (session === undefined)
    return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color="#596AF0" /></View>
  if (!session) return <LoginScreen onLogin={setSession} />

  return <ChatScreen session={session} onLogout={() => logout(session).finally(() => setSession(null))} />
}
