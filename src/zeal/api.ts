import * as SecureStore from 'expo-secure-store'

const CHAT_URL = 'http://114.143.208.204:9095/api'

async function request(path: string, options: RequestInit = {}) {
  // Token saved by auth.ts at login
  const token = await SecureStore.getItemAsync('zeal.access')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 60000)

  try {
    const response = await fetch(`${CHAT_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        'X-Client': 'mobile',
        Authorization: `Bearer ${token}`,
      },
      signal: controller.signal,
    })

    if (response.status === 401) throw new Error('Session expired. Please log in again.')
    if (response.status === 403) throw new Error('You do not have access to the chatbot.')
    if (!response.ok) throw new Error(`Chatbot error (${response.status})`)

    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}

export async function sendMessage(message: string, sessionId?: string) {
  const body: any = await request('/chat/send', {
    method: 'POST',
    body: JSON.stringify({ message, session_id: sessionId }),
  })

  return {
    reply: String(body?.reply ?? ''),
    sessionId: (body?.session_id ?? sessionId) as string | undefined,
  }
}

export const getSessions = () => request('/chat/sessions')

export const getHistory = (sessionId: string) =>
  request(`/chat/history/${encodeURIComponent(sessionId)}`)