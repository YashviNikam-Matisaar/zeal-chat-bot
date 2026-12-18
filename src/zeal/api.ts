import * as SecureStore from 'expo-secure-store'
import { refreshSession } from './auth'

const CHAT_URL = 'http://114.143.208.204:9059/api'

// Numbers stay numbers, as on the web
const asId = (v: string) => (Number(v) > 0 ? Number(v) : v)

// Sends with the saved token; on 401, refreshes once and retries
async function authFetch(url: string, init: RequestInit & { headers: Record<string, string> }) {
  const send = async (token: string | null) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 60000)
    try {
      return await fetch(url, {
        ...init,
        headers: { ...init.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        signal: controller.signal,
      })
    } finally {
      clearTimeout(timer)
    }
  }
  const response = await send(await SecureStore.getItemAsync('zeal.access'))
  if (response.status !== 401) return response
  const fresh = await refreshSession()
  return fresh ? send(fresh) : response
}

async function request(path: string, body?: object, method = body ? 'POST' : 'GET') {
  const [token, tenant, selectedPipeline, defaultPipeline] = await Promise.all(
    ['zeal.access', 'zeal.tenant', SELECTED_PIPELINE_KEY, 'zeal.pipeline'].map(k => SecureStore.getItemAsync(k)))
  const pipeline = selectedPipeline || defaultPipeline
  if (__DEV__) console.log('[ZealChat] request', { path, method, pipelineId: pipeline ?? null, tenantPresent: Boolean(tenant), tokenPresent: Boolean(token) })
  try {
    const response = await authFetch(`${CHAT_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Client': 'mobile',
        ...(tenant ? { 'X-Tenant-Id': tenant, 'Tenant-Id': tenant } : {}),
        ...(pipeline ? { 'X-Pipeline-Id': pipeline } : {}),
      },
      body: body && JSON.stringify({
        ...(path === '/chat/send' ? { data_source: 'auto', language: 'auto' } : {}),
        ...body,
        ...(tenant ? { tenant_id: asId(tenant) } : {}),
        ...(pipeline ? { pipeline_id: asId(pipeline) } : {}),
      }),
    })
    if (__DEV__) console.log('[ZealChat] response', { path, status: response.status, ok: response.ok })

    if (response.status === 401) throw new Error('Session expired. Please log in again.')
    if (response.status === 403) throw new Error('You do not have access to the chatbot.')
    if (!response.ok) throw new Error(`Chatbot error (${response.status})`)

    return await response.json().catch(() => null)
  } catch (error) {
    if (__DEV__) console.warn('[ZealChat] request failed', { path, message: error instanceof Error ? error.message : 'Unknown error' })
    throw error
  }
}

export type Row = Record<string, unknown>
export type PipelineOption = { id: string; name: string; isDefault: boolean }

// Matches LEAD_API_URL in the supplied thirdbranch/config/env.ts; set EXPO_PUBLIC_CRM_API_URL for other environments.
const CRM_URL = (process.env.EXPO_PUBLIC_CRM_API_URL || 'http://114.143.208.204:9098/api').replace(/\/$/, '')
const SELECTED_PIPELINE_KEY = 'zeal.selectedPipeline'

export async function loadPipelineOptions(): Promise<{
  options: PipelineOption[]
  selected: PipelineOption | null
  activeId: string | null
}> {
  const [token, tenant, savedId, defaultId] = await Promise.all([
    SecureStore.getItemAsync('zeal.access'),
    SecureStore.getItemAsync('zeal.tenant'),
    SecureStore.getItemAsync(SELECTED_PIPELINE_KEY),
    SecureStore.getItemAsync('zeal.pipeline'),
  ])
  const activeId = savedId || defaultId
  if (__DEV__) console.log('[ZealPipeline] loading options', { tenantPresent: Boolean(tenant), tokenPresent: Boolean(token), activePipelineId: activeId ?? null })
  const response = await authFetch(`${CRM_URL}/pipelines/options`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Client': 'mobile',
      ...(tenant ? { 'X-Tenant-ID': tenant, 'Tenant-Id': tenant } : {}),
      ...(activeId ? { 'X-Pipeline-Id': activeId } : {}),
    },
  })
  if (__DEV__) console.log('[ZealPipeline] options response', { status: response.status, ok: response.ok })
  if (response.status === 401) throw new Error('Session expired. Please log in again.')
  if (!response.ok) throw new Error(`Could not load pipelines (${response.status}).`)

  const body: any = await response.json().catch(() => null)
  const rawOptions = body?.data ?? body?.Data ?? []
  const options: PipelineOption[] = Array.isArray(rawOptions)
    ? rawOptions.flatMap((item: any) => {
      const id = item?.id ?? item?.Id ?? item?.pipelineId ?? item?.PipelineId
      if (id === null || id === undefined || String(id).trim() === '') return []
      const rawDefault = item?.isDefault ?? item?.IsDefault ?? false
      return [{
        id: String(id),
        name: String(item?.name ?? item?.Name ?? `Pipeline ${id}`),
        isDefault: rawDefault === true || String(rawDefault).toLowerCase() === 'true',
      }]
    })
    : []
  if (__DEV__) console.log('[ZealPipeline] options loaded', { count: options.length })

  // Match web: saved choice, login default, server default, then first available option.
  const selected = options.find(option => String(option.id) === String(activeId))
    || options.find(option => option.isDefault)
    || options[0]
    || null
  // Keep the prior choice if the endpoint temporarily returns no options, as the web does.
  if (selected) await SecureStore.setItemAsync(SELECTED_PIPELINE_KEY, selected.id)

  return { options, selected, activeId: selected?.id ?? activeId ?? null }
}

export const setSelectedPipelineId = (id: string) =>
  SecureStore.setItemAsync(SELECTED_PIPELINE_KEY, id)

export async function sendMessage(message: string, sessionId?: string) {
  const body: any = await request('/chat/send', { message, session_id: sessionId })
  const reply = String(body?.reply ?? '')
  const rows = (Array.isArray(body?.data) ? body.data : []) as Row[]
  if (__DEV__) console.log('[ZealChat] result', {
    hasReply: Boolean(reply),
    rowCount: rows.length,
    genericCrmFailure: /couldn't get|could not fetch|unable to fetch|dashboard data.*crm/i.test(reply),
    sessionIdPresent: Boolean(body?.session_id ?? sessionId),
  })
  return {
    reply,
    rows,
    sessionId: (body?.session_id ?? sessionId) as string | undefined,
  }
}

const id = encodeURIComponent
export const getSessions = async (): Promise<any[]> => (await request('/chat/sessions'))?.sessions ?? []
export const getHistory = async (sid: string): Promise<any[]> => (await request(`/chat/history/${id(sid)}`))?.messages ?? []
export const deleteSession = (sid: string) => request(`/chat/sessions/${id(sid)}`, undefined, 'DELETE')
export const renameSession = (sid: string, title: string) => request(`/chat/sessions/${id(sid)}`, { title }, 'PATCH')
