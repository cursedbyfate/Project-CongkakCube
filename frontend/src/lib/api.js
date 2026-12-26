const API_BASE = (import.meta.env.VITE_API_BASE || '').trim().replace(/\/+$/, '')
const JSON_HEADERS = { 'Content-Type': 'application/json' }

function extractErrorMessage(data, fallback) {
  if (!data) return fallback
  if (typeof data.detail === 'string') return data.detail
  if (Array.isArray(data.detail) && data.detail.length > 0) {
    const first = data.detail[0]
    const field = Array.isArray(first.loc) ? first.loc[first.loc.length - 1] : ''
    return field ? `${field}: ${first.msg}` : first.msg
  }
  return fallback
}

export async function apiRequest(path, options = {}) {
  const { body, headers, ...rest } = options
  const hasBody = body !== undefined
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`

  const response = await fetch(url, {
    ...rest,
    headers: {
      ...(hasBody ? JSON_HEADERS : {}),
      ...headers,
    },
    body: hasBody ? JSON.stringify(body) : undefined,
  })

  if (response.status === 204) {
    return null
  }

  let data = null
  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    try {
      data = await response.json()
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    const message = extractErrorMessage(
      data,
      `Request failed (HTTP ${response.status})`,
    )
    const err = new Error(message)
    err.status = response.status
    throw err
  }

  return data
}

export const presetsApi = {
  list: () => apiRequest('/api/presets'),
  get: (id) => apiRequest(`/api/presets/${id}`),
  create: (payload) => apiRequest('/api/presets', { method: 'POST', body: payload }),
  update: (id, payload) =>
    apiRequest(`/api/presets/${id}`, { method: 'PUT', body: payload }),
  remove: (id) => apiRequest(`/api/presets/${id}`, { method: 'DELETE' }),
}

export const matchesApi = {
  list: ({ presetId, winner } = {}) => {
    const params = new URLSearchParams()
    if (presetId) params.set('preset_id', String(presetId))
    if (winner) params.set('winner', winner)
    const qs = params.toString()
    return apiRequest(qs ? `/api/matches?${qs}` : '/api/matches')
  },
  get: (id) => apiRequest(`/api/matches/${id}`),
  create: (payload) => apiRequest('/api/matches', { method: 'POST', body: payload }),
  update: (id, payload) =>
    apiRequest(`/api/matches/${id}`, { method: 'PUT', body: payload }),
  remove: (id) => apiRequest(`/api/matches/${id}`, { method: 'DELETE' }),
}