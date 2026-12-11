export async function request(path, { token, method = 'GET', body } = {}) {
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(`/api${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 204) return null
  const result = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = Array.isArray(result.detail)
      ? result.detail.map(issue => issue.msg).join('. ')
      : result.detail
    const error = new Error(message || 'The request could not be completed.')
    error.status = response.status
    throw error
  }
  return result
}
