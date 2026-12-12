// The phone app's client for the New Horizon API (new-horizon-web/server/api.js).
// Every request carries the member's Neon Auth JWT; the server takes the
// member id from that token, never from what the app sends.
export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function createApi({ baseUrl, getToken, fetchImpl = (...a) => fetch(...a), onSignedOut = () => {} }) {
  const request = async (path, { method = 'GET', body } = {}) => {
    const token = await getToken()
    if (!token) {
      onSignedOut()
      throw new ApiError(401, 'Please sign in again.')
    }
    const headers = { Accept: 'application/json', Authorization: `Bearer ${token}` }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const res = await fetchImpl(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (res.status === 204) return null
    const data = await res.json().catch(() => null)
    if (res.status === 401) onSignedOut()
    if (!res.ok) throw new ApiError(res.status, data?.message || `Something went wrong (${res.status}).`)
    return data
  }
  const id = encodeURIComponent

  return {
    me: () => request('/me'),
    updateMe: (changes) => request('/me', { method: 'PATCH', body: changes }),
    deleteAccount: () => request('/me', { method: 'DELETE', body: { confirm: 'DELETE' } }),

    community: (state) => request(`/community${state && state !== 'All' ? `?state=${id(state)}` : ''}`),
    likes: () => request('/likes'),
    like: (targetId) => request('/likes', { method: 'POST', body: { targetId } }),
    unlike: (targetId) => request(`/likes/${id(targetId)}`, { method: 'DELETE' }),

    jobs: () => request('/jobs'),
    savedJobs: () => request('/saved-jobs'),
    saveJob: (jobId) => request('/saved-jobs', { method: 'POST', body: { jobId } }),
    unsaveJob: (jobId) => request(`/saved-jobs/${id(jobId)}`, { method: 'DELETE' }),
    applications: () => request('/applications'),
    apply: (jobId, coverText) => request('/applications', { method: 'POST', body: { jobId, coverText: coverText?.trim() ? coverText.trim() : null } }),

    conversations: () => request('/conversations'),
    thread: (partnerId) => request(`/messages/${id(partnerId)}`),
    send: (recipientId, content) => request('/messages', { method: 'POST', body: { recipientId, content } }),
    unreadMessages: () => request('/messages/unread-count'),

    posts: () => request('/posts?limit=10'),
    // The community feed (published stories), newest first. The server caps limit at 100.
    feed: (limit = 50) => request(`/posts?limit=${Math.min(Math.max(Number(limit) || 50, 1), 100)}`),
    post: (postId) => request(`/posts/${id(postId)}`),
    createPost: ({ title, content, category }) =>
      request('/posts', { method: 'POST', body: { title: title.trim(), content: content.trim(), category: category || 'Story' } }),
    likePost: (postId) => request(`/posts/${id(postId)}/like`, { method: 'POST' }),
    unlikePost: (postId) => request(`/posts/${id(postId)}/like`, { method: 'DELETE' }),

    notifications: () => request('/notifications'),
    readNotification: (nid) => request(`/notifications/${id(nid)}/read`, { method: 'POST' }),
    readAllNotifications: () => request('/notifications/read-all', { method: 'POST' }),

    blocks: () => request('/blocks'),
    block: (userId) => request('/blocks', { method: 'POST', body: { userId } }),
    unblock: (userId) => request(`/blocks/${id(userId)}`, { method: 'DELETE' }),
    report: (targetType, targetId, reason, details) =>
      request('/reports', { method: 'POST', body: { targetType, targetId, reason, details: details || null } }),
  }
}
