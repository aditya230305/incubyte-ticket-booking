import { Category, Event, photos } from '@/data/events'

export type Session = { access_token: string; role: 'admin' | 'customer' }
export type ApiEvent = { id: number; code?: string; name: string; category: string; venue: string; starts_at: string; ticket_price: string; seats_available: number; joined?: number }
export type Booking = { id: number; event_id: number; tickets: number; total_price: string; status: 'confirmed' | 'cancelled'; name: string; starts_at: string; venue: string }

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

export async function api<T>(path: string, token?: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(Array.isArray(data.detail) ? data.detail.map((item: { msg: string }) => item.msg).join('. ') : data.detail || 'The request could not be completed.', response.status)
  return data as T
}

export function fromApi(event: ApiEvent): Event {
  const type = event.category.toLowerCase()
  const category: Category = /music|concert|jazz/.test(type) ? 'Music' : /art|theatre/.test(type) ? 'Art' : /night/.test(type) ? 'Night' : /workshop/.test(type) ? 'Workshops' : /market/.test(type) ? 'Markets' : 'Other'
  const image = { Music: photos.music, Art: photos.art, Night: photos.night, Workshops: photos.workshop, Markets: photos.market, Other: photos.hero }[category]
  return { id: String(event.id), code: event.code, title: event.name, category, type: event.category, venue: event.venue, date: event.starts_at, price: Number(event.ticket_price), remaining: event.seats_available, joined: event.joined, capacity: event.joined === undefined ? undefined : event.joined + event.seats_available, lineup: [], image }
}
