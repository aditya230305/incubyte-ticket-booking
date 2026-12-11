import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { request } from './api'
import './style.css'

const money = value => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR',
}).format(value)
const localDate = value => new Date(value).toLocaleString()
const dateInput = value => {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function Account({ signIn }) {
  const [register, setRegister] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const credentials = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError('')
    try {
      if (register) await request('/auth/register', { method: 'POST', body: credentials })
      signIn(await request('/auth/login', { method: 'POST', body: credentials }))
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel mx-auto max-w-md">
    <h2>{register ? 'Create an account' : 'Sign in'}</h2>
    <form className="grid gap-4" onSubmit={submit}>
      <label>Email<input name="email" type="email" autoComplete="email" required /></label>
      <label>Password<input name="password" type="password" minLength={8} maxLength={128}
        autoComplete={register ? 'new-password' : 'current-password'} required /></label>
      <button className="primary" disabled={busy}>{register ? 'Create account' : 'Sign in'}</button>
    </form>
    {error && <p role="alert" className="error">{error}</p>}
    <button className="mt-4" disabled={busy} onClick={() => { setError(''); setRegister(!register) }}>
      {register ? 'Use an existing account' : 'Create an account'}
    </button>
  </section>
}

const filters = [
  ['name', 'Event name', 'text'], ['venue', 'Venue', 'text'], ['category', 'Category', 'text'],
  ['date_from', 'From', 'datetime-local'], ['date_to', 'To', 'datetime-local'],
  ['min_price', 'Minimum price', 'number'], ['max_price', 'Maximum price', 'number'],
]

function Filters({ search, reset }) {
  function submit(event) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const query = new URLSearchParams()
    for (const [key, label, type] of filters) {
      const value = values.get(key).trim()
      if (value) query.set(key, type === 'datetime-local' ? new Date(value).toISOString() : value)
    }
    search(query.toString())
  }

  return <form className="panel mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={submit}>
    {filters.map(([name, label, type]) => <label key={name}>{label}
      <input name={name} type={type} min={type === 'number' ? 0 : undefined}
        step={type === 'number' ? '0.01' : undefined} />
    </label>)}
    <div className="flex items-end gap-2">
      <button className="primary">Search</button><button type="reset" onClick={reset}>Reset</button>
    </div>
  </form>
}

function EventEditor({ event, onSave, onClose, pending }) {
  function submit(action) {
    action.preventDefault()
    const data = Object.fromEntries(new FormData(action.currentTarget))
    onSave({
      ...data, starts_at: new Date(data.starts_at).toISOString(),
      seats_available: Number(data.seats_available),
    })
  }

  return <section className="panel mb-6">
    <h2>{event.id ? 'Edit event' : 'New event'}</h2>
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
      {[['code', 'Event code'], ['name', 'Name'], ['venue', 'Venue'], ['category', 'Category']]
        .map(([name, label]) => <label key={name}>{label}
          <input name={name} defaultValue={event[name]} maxLength={160} required />
        </label>)}
      <label>Starts at<input name="starts_at" type="datetime-local"
        defaultValue={event.starts_at ? dateInput(event.starts_at) : ''} required /></label>
      <label>Ticket price (₹)<input name="ticket_price" type="number" min="0" step="0.01"
        defaultValue={event.ticket_price} required /></label>
      <label>Available seats<input name="seats_available" type="number" min="0" max="1000000000"
        defaultValue={event.seats_available} required /></label>
      <div className="flex items-end gap-2">
        <button className="primary" disabled={pending}>Save event</button>
        <button type="button" disabled={pending} onClick={onClose}>Close</button>
      </div>
    </form>
  </section>
}

function EventCard({ event, pending, admin, book, edit, addSeats, remove }) {
  const closed = !event.seats_available || new Date(event.starts_at) <= new Date()
  return <article className="panel flex flex-col gap-3">
    <p className="category">{event.category}</p>
    <div><h2>{event.name}</h2><p>{event.venue} · {localDate(event.starts_at)}</p></div>
    <p><strong>{money(event.ticket_price)}</strong> per ticket · {event.seats_available} available</p>
    <form className="flex flex-wrap items-end gap-2" onSubmit={action => {
      action.preventDefault()
      book(Number(new FormData(action.currentTarget).get('tickets')))
    }}>
      <label>Tickets<input className="w-24" name="tickets" type="number" min="1"
        max={event.seats_available} defaultValue="1" disabled={closed || pending} required /></label>
      <button className="primary" disabled={closed || pending}>
        {closed ? event.seats_available ? 'Started' : 'Sold out' : 'Book'}
      </button>
    </form>
    {admin && <div className="grid gap-2 border-t border-stone-200 pt-3">
      <div className="flex gap-2">
        <button disabled={pending} onClick={edit}>Edit</button>
        <button disabled={pending} onClick={remove}>Delete</button>
      </div>
      <form className="flex items-end gap-2" onSubmit={action => {
        action.preventDefault()
        addSeats(Number(new FormData(action.currentTarget).get('seats')))
      }}>
        <label>Extra seats<input className="w-24" name="seats" type="number" min="1"
          max="1000000000" defaultValue="1" disabled={pending} required /></label>
        <button disabled={pending}>Add seats</button>
      </form>
    </div>}
  </article>
}

function Dashboard({ session, signOut }) {
  const { access_token: token, role } = session
  const [tab, setTab] = useState('events')
  const [events, setEvents] = useState(null)
  const [bookings, setBookings] = useState(null)
  const [editor, setEditor] = useState(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [refreshError, setRefreshError] = useState('')
  const [pending, setPending] = useState(new Set())
  const locks = useRef(new Set())
  const search = useRef('')
  const latest = useRef({ events: 0, bookings: 0 })

  async function refresh(list) {
    const version = ++latest.current[list]
    const path = list === 'bookings' ? '/bookings/me'
      : search.current ? `/events/search?${search.current}` : '/events'
    try {
      const result = await request(path, { token })
      if (version !== latest.current[list]) return
      if (list === 'events') setEvents(result)
      else setBookings(result)
    } catch (failure) {
      if (version !== latest.current[list]) return
      if (failure.status === 401) signOut('Your session expired. Please sign in again.')
      else setRefreshError(failure.message)
    }
  }

  useEffect(() => { refresh('events'); refresh('bookings') }, [token])

  function applySearch(value) {
    search.current = value
    setRefreshError('')
    refresh('events')
  }

  async function mutate(key, path, method, body, success, afterSave) {
    if (locks.current.has(key)) return
    locks.current.add(key)
    setPending(new Set(locks.current))
    setMessage('')
    setError('')
    setRefreshError('')
    try {
      await request(path, { token, method, body })
      setMessage(success)
      afterSave?.()
      await Promise.all([refresh('events'), refresh('bookings')])
    } catch (failure) {
      if (failure.status === 401) signOut('Your session expired. Please sign in again.')
      else {
        setError(failure.message)
        if (failure.status === 409) await Promise.all([refresh('events'), refresh('bookings')])
      }
    } finally {
      locks.current.delete(key)
      setPending(new Set(locks.current))
    }
  }

  return <>
    <nav aria-label="Account" className="mb-8 flex flex-wrap items-center gap-2">
      <button aria-pressed={tab === 'events'} onClick={() => setTab('events')}>Events</button>
      <button aria-pressed={tab === 'bookings'} onClick={() => setTab('bookings')}>My Bookings</button>
      <button className="ml-auto" onClick={() => signOut()}>Sign out</button>
    </nav>
    {message && <p className="notice" role="status">{message}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {refreshError && <p className="error" role="alert">{refreshError}
      {' '}<button onClick={() => { setRefreshError(''); refresh('events'); refresh('bookings') }}>Retry refresh</button>
    </p>}
    {tab === 'events' ? <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1>Upcoming events</h1>
        {role === 'admin' && <button className="primary" onClick={() => setEditor({})}>New event</button>}
      </div>
      <Filters search={applySearch} reset={() => applySearch('')} />
      {editor && <EventEditor key={editor.id ?? 'new'} event={editor}
        pending={pending.has(editor.id ? `event-${editor.id}` : 'new')}
        onClose={() => setEditor(null)} onSave={data => mutate(
          editor.id ? `event-${editor.id}` : 'new',
          editor.id ? `/events/${editor.id}` : '/events',
          editor.id ? 'PUT' : 'POST', data, 'Event saved.', () => setEditor(null))} />}
      {events === null && !refreshError && <p role="status">Loading events…</p>}
      {events?.length === 0 && <p>No upcoming events match your search.</p>}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {events?.map(event => {
          const key = `event-${event.id}`
          const path = `/events/${event.id}`
          return <EventCard key={event.id} event={event} pending={pending.has(key)}
            admin={role === 'admin'} edit={() => setEditor(event)}
            book={tickets => mutate(key, `${path}/book`, 'POST', { tickets }, 'Booking confirmed.')}
            addSeats={seats => mutate(key, `${path}/add-seats`, 'POST', { seats }, 'Seats added.')}
            remove={() => {
              if (window.confirm(`Delete ${event.name}?`)) mutate(key, path, 'DELETE', undefined, 'Event deleted.')
            }} />
        })}
      </div>
    </> : <>
      <h1 className="mb-5">My Bookings</h1>
      {bookings === null && !refreshError && <p role="status">Loading bookings…</p>}
      {bookings?.length === 0 && <p>You have no bookings yet.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {bookings?.map(booking => {
          const key = `booking-${booking.id}`
          const cancellable = booking.status === 'confirmed' && new Date(booking.starts_at) > new Date()
          return <article className="panel grid gap-2" key={booking.id}>
            <p className="category">{booking.status}</p>
            <h2>{booking.name}</h2>
            <p>{booking.venue} · {localDate(booking.starts_at)}</p>
            <p>{booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'} · {money(booking.total_price)}</p>
            {cancellable && <button className="justify-self-start" disabled={pending.has(key)}
              onClick={() => mutate(key, `/bookings/${booking.id}/cancel`, 'POST', undefined, 'Booking cancelled.')}>
              Cancel booking
            </button>}
          </article>
        })}
      </div>
    </>}
  </>
}

function App() {
  const [session, setSession] = useState(null)
  const [notice, setNotice] = useState('')
  return <>
    <header className="border-b border-stone-300 bg-white">
      <div className="mx-auto max-w-6xl px-5 py-5 text-xl font-bold tracking-tight">Box Office</div>
    </header>
    <main className="mx-auto max-w-6xl px-5 py-9">
      {notice && <p className="notice" role="status">{notice}</p>}
      {session ? <Dashboard session={session} signOut={(message = '') => {
        setSession(null); setNotice(message)
      }} /> : <Account signIn={account => { setNotice(''); setSession(account) }} />}
    </main>
  </>
}

createRoot(document.getElementById('root')).render(<App />)
