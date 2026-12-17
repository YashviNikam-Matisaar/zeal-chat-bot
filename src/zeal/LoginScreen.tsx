import { useState } from 'react'
import { ScrollView, StyleSheet, Text, ToastAndroid, TouchableOpacity } from 'react-native'
import { TextInput } from 'react-native-paper'
import { SafeAreaView } from 'react-native-safe-area-context'
import { login, AuthError, Session } from './auth'

const inputProps = {
  mode: 'outlined',
  outlineColor: '#E5E7EB',
  activeOutlineColor: '#596AF0',
  autoCapitalize: 'none',
  autoCorrect: false,
} as const

export default function LoginScreen({ onLogin }: { onLogin: (s: Session) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [hidden, setHidden] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    if (!email.trim() || !password) return setError('Email and password are required')
    setLoading(true)
    setError('')
    try {
      onLogin(await login(email.trim().toLowerCase(), password))
    } catch (e) {
      const message = e instanceof AuthError ? e.message : 'Something went wrong. Please try again.'
      setError(message)
      ToastAndroid.show(message, ToastAndroid.LONG)
      setLoading(false)
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.logo}>LeadNest</Text>
        <Text style={styles.subtitle}>Sign in to continue</Text>
        <TextInput {...inputProps} style={styles.input} label="Email" keyboardType="email-address"
          value={email} onChangeText={setEmail} />
        <TextInput {...inputProps} style={styles.input} label="Password" secureTextEntry={hidden}
          value={password} onChangeText={setPassword}
          right={<TextInput.Icon icon={hidden ? 'eye-off' : 'eye'} onPress={() => setHidden(!hidden)} />} />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <TouchableOpacity style={[styles.button, loading && { opacity: 0.7 }]} disabled={loading} onPress={submit}>
          <Text style={styles.buttonText}>{loading ? 'Signing In...' : 'Login'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  content: { paddingHorizontal: 24, paddingTop: 40, paddingBottom: 32 },
  logo: { marginTop: 90, marginBottom: 8, fontSize: 30, fontWeight: '700', textAlign: 'center', color: '#111827' },
  subtitle: { textAlign: 'center', color: '#6B7280', marginBottom: 40 },
  input: { marginBottom: 16, backgroundColor: '#fff' },
  error: { color: '#DC2626', fontSize: 14, marginBottom: 8 },
  button: { height: 52, marginTop: 12, borderRadius: 12, backgroundColor: '#596AF0', justifyContent: 'center', alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
})
