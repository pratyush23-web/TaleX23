const DEFAULT_BACKEND_URL = import.meta.env.DEV ? '' : 'http://localhost:5000'
export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || DEFAULT_BACKEND_URL
).replace(/\/$/, '')

export class ApiClientError extends Error {
  constructor(message, status, data = null) {
    super(message)
    this.name = 'ApiClientError'
    this.status = status
    this.data = data
  }
}

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  const headers = {}
  if (body !== undefined && !isFormData) {
    headers['Content-Type'] = 'application/json'
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? (isFormData ? body : JSON.stringify(body)) : undefined,
  })

  let payload = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (!response.ok || (payload && payload.success === false)) {
    throw new ApiClientError(
      payload?.message || `Request failed with status ${response.status}`,
      response.status,
      payload
    )
  }

  return payload
}

function toQueryString(params = {}) {
  const sp = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v).trim())
    }
  })
  const qs = sp.toString()
  return qs ? `?${qs}` : ''
}

// ── Auth ──────────────────────────────────────────────────
export function registerUser(credentials) {
  return apiRequest('/api/auth/register', { method: 'POST', body: credentials })
}

export function loginUser(credentials) {
  return apiRequest('/api/auth/login', { method: 'POST', body: credentials })
}

export function logoutUser(token) {
  return apiRequest('/api/auth/logout', { method: 'POST', token })
}

export function fetchCurrentUser(token) {
  return apiRequest('/api/auth/me', { method: 'GET', token })
}

// ── Users & Profiles ──────────────────────────────────────
export function updateUserProfile(profileData, token) {
  return apiRequest('/api/users/profile', { method: 'PUT', body: profileData, token })
}

export function updateProfileImage(profileImage, token) {
  return apiRequest('/api/users/profile-image', {
    method: 'PATCH',
    body: { profileImage },
    token,
  })
}

export function uploadAvatar(file, token) {
  const formData = new FormData()
  formData.append('avatar', file)
  return apiRequest('/api/upload/avatar', {
    method: 'POST',
    body: formData,
    token,
  })
}

export function updateUserLocation(location, token) {
  return apiRequest('/api/users/location', { method: 'PATCH', body: { location }, token })
}

export function updateUserAvailability(availability, token) {
  return apiRequest('/api/users/availability', { method: 'PATCH', body: availability, token })
}

export function addUserSkill(type, skillData, token) {
  return apiRequest(`/api/users/skills/${type}`, { method: 'POST', body: skillData, token })
}

export function updateUserSkill(type, skillEntryId, updates, token) {
  return apiRequest(`/api/users/skills/${type}/${skillEntryId}`, {
    method: 'PATCH',
    body: updates,
    token,
  })
}

export function removeUserSkill(type, skillEntryId, token) {
  return apiRequest(`/api/users/skills/${type}/${skillEntryId}`, {
    method: 'DELETE',
    token,
  })
}

export function exploreUsers(params = {}, token = null) {
  return apiRequest(`/api/users/explore${toQueryString(params)}`, { token })
}

export function fetchUserById(id, token = null) {
  return apiRequest(`/api/users/${encodeURIComponent(id)}`, { token })
}

// ── Safety (Block / Report) ───────────────────────────────
export function fetchBlockedUsers(token) {
  return apiRequest('/api/users/blocked', { token })
}

export function blockUser(userId, token) {
  return apiRequest(`/api/users/${userId}/block`, { method: 'POST', token })
}

export function unblockUser(userId, token) {
  return apiRequest(`/api/users/${userId}/block`, { method: 'DELETE', token })
}

export function reportUser(userId, payload, token) {
  return apiRequest(`/api/users/${userId}/report`, { method: 'POST', body: payload, token })
}

// ── Skills Catalog ────────────────────────────────────────
export function fetchSkillsCatalog(params = {}) {
  return apiRequest(`/api/skills${toQueryString(params)}`)
}

export function createCatalogSkill(payload, token) {
  return apiRequest('/api/skills', { method: 'POST', body: payload, token })
}

// ── Matching Engine ───────────────────────────────────────
export function fetchMatches(params = {}, token) {
  return apiRequest(`/api/matches${toQueryString(params)}`, { token })
}

export function fetchMatchWithUser(userId, token) {
  return apiRequest(`/api/matches/${userId}`, { token })
}

// ── Connections ───────────────────────────────────────────
export function sendConnectionRequest(payload, token) {
  return apiRequest('/api/connections/request', { method: 'POST', body: payload, token })
}

export function fetchReceivedRequests(params = {}, token) {
  return apiRequest(`/api/connections/received${toQueryString(params)}`, { token })
}

export function fetchSentRequests(params = {}, token) {
  return apiRequest(`/api/connections/sent${toQueryString(params)}`, { token })
}

export function fetchAcceptedConnections(token) {
  return apiRequest('/api/connections', { token })
}

export function acceptConnectionRequest(connectionId, token) {
  return apiRequest(`/api/connections/${connectionId}/accept`, { method: 'PATCH', token })
}

export function rejectConnectionRequest(connectionId, token) {
  return apiRequest(`/api/connections/${connectionId}/reject`, { method: 'PATCH', token })
}

export function cancelSentConnectionRequest(connectionId, token) {
  return apiRequest(`/api/connections/${connectionId}/cancel`, { method: 'DELETE', token })
}

export function removeConnection(connectionId, token) {
  return apiRequest(`/api/connections/${connectionId}`, { method: 'DELETE', token })
}

// ── Notifications ─────────────────────────────────────────
export function fetchNotifications(params = {}, token) {
  return apiRequest(`/api/notifications${toQueryString(params)}`, { token })
}

export function markNotificationRead(notificationId, token) {
  return apiRequest(`/api/notifications/${notificationId}/read`, { method: 'PATCH', token })
}

export function markAllNotificationsRead(token) {
  return apiRequest('/api/notifications/read-all', { method: 'PATCH', token })
}

// ── Messages & Conversations ──────────────────────────────
export function fetchConversations(token) {
  return apiRequest('/api/messages/conversations', { token })
}

export function createOrGetConversation(partnerId, token) {
  return apiRequest('/api/messages/conversations', {
    method: 'POST',
    body: { partnerId },
    token,
  })
}

export function fetchConversationMessages(conversationId, params = {}, token) {
  return apiRequest(`/api/messages/${conversationId}${toQueryString(params)}`, { token })
}

export function sendMessageRest(conversationId, message, token) {
  return apiRequest(`/api/messages/${conversationId}`, {
    method: 'POST',
    body: { message },
    token,
  })
}

export function markConversationReadRest(conversationId, token) {
  return apiRequest(`/api/messages/${conversationId}/read`, { method: 'PATCH', token })
}

// ── Sessions ──────────────────────────────────────────────
export function scheduleSessionApi(payload, token) {
  return apiRequest('/api/sessions', { method: 'POST', body: payload, token })
}

export function fetchSessions(params = {}, token) {
  return apiRequest(`/api/sessions${toQueryString(params)}`, { token })
}

export function updateSessionApi(sessionId, payload, token) {
  return apiRequest(`/api/sessions/${sessionId}`, { method: 'PATCH', body: payload, token })
}

export function confirmSessionApi(sessionId, token) {
  return apiRequest(`/api/sessions/${sessionId}/confirm`, { method: 'PATCH', token })
}

export function completeSessionApi(sessionId, token) {
  return apiRequest(`/api/sessions/${sessionId}/complete`, { method: 'PATCH', token })
}

export function cancelSessionApi(sessionId, token) {
  return apiRequest(`/api/sessions/${sessionId}/cancel`, { method: 'PATCH', token })
}

// ── Reviews ───────────────────────────────────────────────
export function submitReviewApi(payload, token) {
  return apiRequest('/api/reviews', { method: 'POST', body: payload, token })
}

export function fetchUserReviews(userId) {
  return apiRequest(`/api/reviews/user/${userId}`)
}

export function fetchSessionReviews(sessionId, token) {
  return apiRequest(`/api/reviews/session/${sessionId}`, { token })
}
