import * as SecureStore from 'expo-secure-store'

// Same staging auth server as the main app
const AUTH_URL = 'http://114.143.208.204:9097/api'
const MAX_AGE = 7 * 24 * 60 * 60 * 1000 // 7 days, as in the main app
const KEYS = ['zeal.access', 'zeal.refresh', 'zeal.name', 'zeal.role', 'zeal.savedAt', 'zeal.tenant', 'zeal.pipeline'] as const

export type Session = { accessToken: string, refreshToken: string, name: string, role: string }

export class AuthError extends Error {}

const squash = (v: unknown) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
const isAdmin = (r: string) => ['admin', 'administrator', 'tenantadmin'].includes(r)
const isOtherStaff = (r: string) => /^(rm|manager|reportingmanagers?|counsel+[oe]rs?)$/.test(r)

function tokenRoles(token: string): unknown[] {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(part + '='.repeat((4 - part.length % 4) % 4)))
    return Object.entries(payload)
      .filter(([k]) => /(^|\/)roles?$/i.test(k))
      .flatMap(([, v]) => v)
  } catch {
    return []
  }
}

// Same access rule as the web (useChatbotAccess)
const PERMISSIONS = ['chatbot', 'chatbotaccess', 'zealai', 'aiassistant']

function profileRole(user: any, token: string): string {
  const values = [
    ...tokenRoles(token),
    ...['roles', 'roleNames', 'systemRoles', 'userTypes'].flatMap(k => {
      const value = user?.[k]
      return Array.isArray(value) ? value : value == null ? [] : [value]
    }),
  ]
  const names = values.map(value => typeof value === 'string' ? value : String((value as any)?.name ?? (value as any)?.roleName ?? (value as any)?.title ?? '')).filter(Boolean)
  const squashRole = (value: string) => squash(value)
  if (user?.isAdmin === true || names.some(value => isAdmin(squashRole(value)))) return 'Admin'
  if (names.some(value => /^(rm|reportingmanager)$/.test(squashRole(value)))) return 'Reporting Manager'
  const direct = user?.role ?? user?.roleName ?? user?.userRole ?? user?.designation ?? user?.userType ?? user?.title
  if (typeof direct === 'string' && direct.trim()) return direct.trim()
  if (direct && typeof direct === 'object') {
    const label = direct.name ?? direct.roleName ?? direct.title
    if (typeof label === 'string' && label.trim()) return label.trim()
  }
  return names[0] || 'Team member'
}

function canUseChatbot(user: any, token: string) {
  const flags = [user?.canAccessChatbot, user?.hasChatbotAccess]
  if (flags.includes(true)) return true
  if (flags.includes(false)) return false
  if (user?.isSupportTeam === true || user?.isAdmin === true) return true
  if ([user?.permissions ?? []].flat().some(p => PERMISSIONS.includes(squash(p)))) return true

  // As in the main app, the token's role wins over the login response
  const known = (list: unknown[]) => list.map(squash).filter(r => isAdmin(r) || isOtherStaff(r))
  let roles = known(tokenRoles(token))
  if (!roles.length)
    roles = known(['roles', 'roleNames', 'systemRoles', 'userTypes'].flatMap(k => user?.[k] ?? []))
  return roles.some(isAdmin)
}

async function post(path: string, body: object, token?: string) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)
  try {
    return await fetch(`${AUTH_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Client': 'mobile',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timer)
  }
}

let expired = () => {}
export const onSessionExpired = (listener: () => void) => { expired = listener }

let refreshing: Promise<string | null> | null = null

// One refresh at a time; same request as the main app. null = the person must log in again.
export function refreshSession() {
  refreshing ??= doRefresh().finally(() => { refreshing = null })
  return refreshing
}

async function doRefresh(): Promise<string | null> {
  const [accessToken, refreshToken] = await Promise.all(
    ['zeal.access', 'zeal.refresh'].map(k => SecureStore.getItemAsync(k)))

  if (refreshToken) {
    // A network failure throws here, so a weak signal doesn't log anyone out
    const response = await post('/Auth/refresh-token', {
      refreshToken, RefreshToken: refreshToken, accessToken, AccessToken: accessToken,
    }, accessToken ?? undefined)
    const body: any = await response.json().catch(() => null)
    const data = body?.data ?? body
    const next: string | undefined = data?.accessToken ?? data?.token
    if (response.ok && next) {
      await SecureStore.setItemAsync('zeal.access', next)
      await SecureStore.setItemAsync('zeal.refresh', data.refreshToken ?? refreshToken)
      return next
    }
    if (![400, 401, 403].includes(response.status) && !response.ok)
      throw new Error('Could not renew your login. Please try again.')
  }

  await clear()
  expired()
  return null
}

const revoke = (refreshToken: string, accessToken: string) =>
  post('/Auth/logout', { refreshToken, RefreshToken: refreshToken }, accessToken).catch(() => {})

export async function login(email: string, password: string): Promise<Session> {
  const response = await post('/Auth/login', { username: email, password })
    .catch(() => { throw new AuthError('Unable to connect. Please try again.') })
  const body: any = await response.json().catch(() => null)
  if (response.status === 401) throw new AuthError('Invalid username or password.')

  const user = body?.data ?? body
  const accessToken: string = user?.accessToken ?? user?.token
  const refreshToken: string = user?.refreshToken ?? ''
  if (!response.ok || !accessToken)
    throw new AuthError(body?.message || 'Login failed. Please try again.')

  if (!canUseChatbot(user, accessToken)) {
    void revoke(refreshToken, accessToken)
    throw new AuthError('You do not have chatbot access')
  }

  const session = { accessToken, refreshToken, name: user.fullName || email, role: profileRole(user, accessToken) }
  // Tenant and default pipeline come from the logged-in user, never from the app
  const tenant = String(user.tenantId ?? user.TenantId ?? user.tenant_id ?? '')
  const pipeline = String(user.defaultPipelineId ?? user.DefaultPipelineId ?? '')
  await SecureStore.deleteItemAsync('zeal.selectedPipeline')
  const values = [accessToken, refreshToken, session.name, session.role, String(Date.now()), tenant, pipeline]
  await Promise.all(KEYS.map((k, i) => SecureStore.setItemAsync(k, values[i])))
  return session
}

const clear = () => Promise.all([...KEYS, 'zeal.selectedPipeline'].map(k => SecureStore.deleteItemAsync(k)))

export async function restore(): Promise<Session | null> {
  const [accessToken, refreshToken, name, role, savedAt] =
    await Promise.all(KEYS.map(k => SecureStore.getItemAsync(k)))
  if (!accessToken || Date.now() - Number(savedAt) > MAX_AGE) {
    await clear()
    return null
  }
  return { accessToken, refreshToken: refreshToken ?? '', name: name ?? '', role: role ?? profileRole({}, accessToken) }
}

export async function logout(session: Session) {
  // Read the latest tokens: they may have been refreshed since login
  const [access, refresh] = await Promise.all(
    ['zeal.access', 'zeal.refresh'].map(k => SecureStore.getItemAsync(k)))
  await clear()
  void revoke(refresh ?? session.refreshToken, access ?? session.accessToken)
}
