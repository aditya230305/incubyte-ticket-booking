'use client'

import Link from 'next/link'
import { useRef, useState, type FormEvent } from 'react'
import { api } from '@/lib/api'
import { dateLabel } from '@/data/events'
import { useBox } from './Shell'

type Editor = { id?: string; code?: string; name?: string; venue?: string; category?: string; date?: string; price?: number; remaining?: number }
const localInput = (date: string) => {
  const time = new Date(date)
  return new Date(time.getTime() - time.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function Admin() {
  const { session, ready, events, refresh } = useBox()
  const [editor, setEditor] = useState<Editor | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const lock = useRef(false)
  if (!ready) return <p className="shell screen" role="status">Loading account…</p>
  if (session?.role !== 'admin') return <section className="shell screen"><div className="paper"><h1>Administrator access</h1><Link className="pill primary" href="/account?next=/admin">Sign in</Link></div></section>
  const token = session.access_token

  async function change(path: string, method: string, body?: unknown, close = false) {
    if (lock.current) return
    lock.current = true
    setPending(true); setError(''); setNotice('')
    try {
      await api(path, token, method, body)
      if (close) setEditor(null)
      setNotice(method === 'DELETE' ? 'Event deleted.' : 'Event updated.')
      await refresh()
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'The update failed.') }
    finally { lock.current = false; setPending(false) }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    void change(editor.id ? `/events/${editor.id}` : '/events', editor.id ? 'PUT' : 'POST', {
      ...fields, starts_at: new Date(String(fields.starts_at)).toISOString(), seats_available: Number(fields.seats_available),
    }, true)
  }
  return <section className="shell screen">
    <div className="section-heading"><div><p className="eyebrow">Administration</p><h1>Manage events</h1></div><button className="pill primary" disabled={pending} onClick={() => setEditor({})}>New event</button></div>
    {error && <p role="alert" className="error">{error}</p>}{notice && <p role="status">{notice}</p>}
    {editor && <section className="paper admin-editor" key={editor.id ?? 'new'}>
      <h2>{editor.id ? 'Edit event' : 'New event'}</h2><form className="form-grid" onSubmit={save}>
        <div className="filter-panel">{(['code', 'name', 'venue', 'category'] as const).map(field => <label key={field}>{field === 'code' ? 'Event code' : field[0].toUpperCase() + field.slice(1)}<input name={field} defaultValue={editor[field]} maxLength={160} required /></label>)}</div>
        <div className="filter-panel"><label>Starts at<input type="datetime-local" name="starts_at" defaultValue={editor.date ? localInput(editor.date) : undefined} required /></label><label>Ticket price (₹)<input type="number" step="0.01" min="0" name="ticket_price" defaultValue={editor.price} required /></label><label>Available seats<input name="seats_available" type="number" min="0" max="1000000000" defaultValue={editor.remaining} required /></label></div>
        <div className="actions"><button className="pill primary" disabled={pending}>Save event</button><button type="button" className="pill outline" disabled={pending} onClick={() => setEditor(null)}>Close</button></div>
      </form>
    </section>}
    <div className="ticket-list">{events.map(event => <article key={event.id} className="paper admin-row">
      <div><h2>{event.title}</h2><p>{dateLabel(event.date)} · {event.venue} · {event.remaining} seats</p></div>
      <div className="actions"><button className="pill outline" disabled={pending} onClick={() => setEditor({ id: event.id, code: event.code, name: event.title, venue: event.venue, category: event.type, date: event.date, price: event.price, remaining: event.remaining })}>Edit</button><button className="pill outline" disabled={pending} onClick={() => {
        if (window.confirm(`Delete ${event.title}?`)) void change(`/events/${event.id}`, 'DELETE')
      }}>Delete</button></div>
      <form className="actions" onSubmit={action => {
        action.preventDefault()
        void change(`/events/${event.id}/add-seats`, 'POST', { seats: Number(new FormData(action.currentTarget).get('seats')) })
      }}><label>Extra seats<input type="number" name="seats" min="1" max="1000000000" defaultValue="1" required /></label><button className="pill outline" disabled={pending}>Add seats</button></form>
    </article>)}</div>
  </section>
}
