'use client'

import Link from 'next/link'
import { ArrowUpRight, CalendarPlus, Ticket } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { dateLabel, money, sampleEvents, timeLabel } from '@/data/events'
import { api } from '@/lib/api'
import { EventCard } from './Discovery'
import { addToCalendar } from './Checkout'
import { useBox } from './Shell'

export function Tickets() {
  const { session, events, saved, demoTickets, bookings, refreshBookings, refresh } = useBox()
  const [tab, setTab] = useState('Upcoming')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState<number | null>(null)
  const busy = useRef(false)
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'saved') setTab('Saved')
  }, [])
  useEffect(() => {
    let active = true
    refreshBookings().catch(failure => { if (active) setError(failure.message) })
    return () => { active = false }
  }, [refreshBookings])
  const byId = new Map([...sampleEvents, ...events].map(event => [event.id, event]))
  const savedEvents = saved.flatMap(id => { const event = byId.get(id); return event ? [event] : [] })
  const now = Date.now()
  const live = bookings.filter(booking => (booking.status === 'confirmed' && Date.parse(booking.starts_at) > now) === (tab === 'Upcoming'))
  const demo = demoTickets.filter(ticket => (Date.parse(ticket.event.date) > now) === (tab === 'Upcoming'))

  async function cancel(id: number) {
    if (busy.current || !session) return
    busy.current = true
    setPending(id)
    setError('')
    setNotice('')
    try {
      await api(`/bookings/${id}/cancel`, session.access_token, 'POST')
      setNotice('Booking cancelled.')
      await Promise.all([refreshBookings(), refresh()])
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not cancel the booking.') }
    finally { busy.current = false; setPending(null) }
  }

  return <section className="shell screen">
    <div className="section-heading"><div><p className="eyebrow">Your plans</p><h1>My Tickets</h1></div><Link href="/explore" className="pill outline">Explore <ArrowUpRight size={18} aria-hidden /></Link></div>
    <div className="category-tabs" role="group" aria-label="Ticket views">{['Upcoming', 'Past', 'Saved'].map(value => <button key={value} aria-pressed={tab === value} onClick={() => setTab(value)}>{value}</button>)}</div>
    {error && <p className="error" role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {tab === 'Saved' ? <>
      {!savedEvents.length && <div className="paper"><h2>No saved events</h2><p>Save events from Explore to find them here later.</p></div>}
      <div className="event-grid">{savedEvents.map(event => <EventCard key={event.id} event={event} />)}</div>
    </> : <>
      {!session && <p><Link className="text-link" href="/account?next=/tickets">Sign in for live bookings <ArrowUpRight size={16} aria-hidden /></Link></p>}
      {!live.length && !demo.length && <div className="paper"><h2>No {tab.toLowerCase()} tickets</h2><p>Your bookings will appear here.</p></div>}
      <div className="ticket-list">
        {live.map(booking => <article className="paper ticket-list-item" key={booking.id}>
          <Ticket aria-hidden /><div><p className="eyebrow">{booking.status}</p><h2>{booking.name}</h2><p>{booking.venue} · {dateLabel(booking.starts_at)} · {timeLabel(booking.starts_at)} IST</p><p>{booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'} · {money(Number(booking.total_price))}</p></div>
          {tab === 'Upcoming' && <button className="pill outline" disabled={pending !== null} onClick={() => void cancel(booking.id)}>{pending === booking.id ? 'Cancelling…' : 'Cancel booking'}</button>}
        </article>)}
        {demo.map(ticket => <article className="paper ticket-list-item" key={ticket.id}>
          <Ticket aria-hidden /><div><p className="eyebrow">Sample ticket</p><h2>{ticket.event.title}</h2><p>{ticket.quantity} {ticket.quantity === 1 ? 'ticket' : 'tickets'} · {dateLabel(ticket.event.date)}</p></div>
          {tab === 'Upcoming' && <button className="pill outline" onClick={() => addToCalendar(ticket.event)}><CalendarPlus size={18} aria-hidden /> Add to calendar</button>}
        </article>)}
      </div>
    </>}
  </section>
}
