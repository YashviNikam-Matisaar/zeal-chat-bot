import * as SecureStore from 'expo-secure-store'

const CHAT_URL = 'http://114.143.208.204:9095/api'

// Numbers stay numbers, as on the web
const asId = (v: string) => (Number(v) > 0 ? Number(v) : v)

async function request(path: string, body?: object) {
  const [token, tenant, pipeline] = await Promise.all(
    ['zeal.access', 'zeal.tenant', 'zeal.pipeline'].map(k => SecureStore.getItemAsync(k)))
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 60000)

  try {
    const response = await fetch(`${CHAT_URL}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Client': 'mobile',
        Authorization: `Bearer ${token}`,
        ...(tenant ? { 'X-Tenant-Id': tenant } : {}),
        ...(pipeline ? { 'X-Pipeline-Id': pipeline } : {}),
      },
      body: body && JSON.stringify({
        ...body,
        ...(tenant ? { tenant_id: asId(tenant) } : {}),
        ...(pipeline ? { pipeline_id: asId(pipeline) } : {}),
      }),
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
  const body: any = await request('/chat/send', { message, session_id: sessionId })
  return {
    reply: String(body?.reply ?? ''),
    sessionId: (body?.session_id ?? sessionId) as string | undefined,
  }
}

export const getSessions = () => request('/chat/sessions')

export const getHistory = (sessionId: string) =>
  request(`/chat/history/${encodeURIComponent(sessionId)}`)
