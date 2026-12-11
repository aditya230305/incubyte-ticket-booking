'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, CalendarDays, Clock, Flame, Heart, MapPin, Users } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { dateLabel, type Event, isOpen, money, timeLabel } from '@/data/events'
import { useBox } from './Shell'

export function useEvent(id: string) {
  const { events, examples, ready, loading, session } = useBox()
  return { event: events.find(item => item.id === id) ?? examples.find(item => item.id === id), loading: !ready || loading, session }
}

export function MissingEvent({ loading, signedIn, path }: { loading: boolean; signedIn: boolean; path: string }) {
  return <section className="shell screen"><div className="paper">
    <h1>{loading ? 'Loading event…' : 'Event unavailable'}</h1>
    {!loading && <p>{signedIn ? 'This event may have started or been removed.' : 'Sign in to view this event.'}</p>}
    {!loading && <Link className="pill primary" href={signedIn ? '/explore' : `/account?next=${encodeURIComponent(path)}`}>{signedIn ? 'Explore events' : 'Sign in'} <ArrowUpRight size={18} aria-hidden /></Link>}
  </div></section>
}

export function LineupAvatar({ artist }: { artist: Event['lineup'][number] }) {
  return <li className="lineup-item"><span aria-hidden>{artist.name.split(' ').map(word => word[0]).join('')}</span><div><strong>{artist.name}</strong><small>{artist.role}</small></div></li>
}

export function EventDetails({ id }: { id: string }) {
  const { event, loading, session } = useEvent(id)
  const { saved, toggleSave } = useBox()
  const reduced = useReducedMotion()
  if (!event) return <MissingEvent loading={loading} signedIn={!!session} path={`/events/${id}`} />
  const open = isOpen(event)
  const selected = saved.includes(id)
  const mapQuery = event.coords ? event.coords.join(',') : event.venue
  const percent = event.capacity ? Math.min(100, 100 * (event.joined ?? 0) / event.capacity) : undefined
  return <section className="detail-shell shell screen">
    <div className="detail-main">
      <div className="detail-hero">
        <Image src={event.image} alt="" fill priority sizes="(max-width: 850px) 100vw, 65vw" />
        <div className="event-overlay" />
        <div className="detail-actions"><Link href="/explore" className="icon-button light" aria-label="Back to explore"><ArrowLeft size={22} aria-hidden /></Link><button className="icon-button light" aria-label={selected ? 'Remove saved event' : 'Save event'} aria-pressed={selected} onClick={() => toggleSave(id)}><Heart size={19} fill={selected ? 'currentColor' : 'none'} aria-hidden /></button></div>
        <div className="detail-title"><p>{event.type}{event.sample ? ' · Sample event' : ''}</p><h1>{event.title}</h1></div>
      </div>
      <div className="date-strip"><div><CalendarDays aria-hidden /><span><small>Date</small>{dateLabel(event.date)}</span></div><div><Clock aria-hidden /><span><small>Time</small>{event.time ?? `${timeLabel(event.date)} IST`}</span></div></div>
      <motion.div className="detail-sheet" initial={{ y: reduced ? 0 : 10, opacity: reduced ? 1 : .8 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: reduced ? 0 : .3 }}>
        <div className="about-grid"><div><h2>About the event</h2><p>{event.description || `${event.type} at ${event.venue}.`}</p></div>
          <a className="map-card" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`} target="_blank" rel="noreferrer"><span><MapPin size={22} aria-hidden /></span>View location <ArrowUpRight size={15} aria-hidden /></a></div>
        {event.lineup.length > 0 && <section className="lineup"><h2>Lineup</h2><ul>{event.lineup.map(artist => <LineupAvatar key={artist.name} artist={artist} />)}</ul></section>}
        <div className="feature-chips">{['Venue map', ...(event.lineup.length ? ['Artist lineup'] : []), 'Event details', 'Reserve spot', 'Limited seats'].map(label => <span key={label}>✦ {label}</span>)}</div>
      </motion.div>
    </div>
    <aside className="reserve-card paper"><p className="eyebrow">Tickets</p><h2>Reserve your spot</h2><p className="reserve-price">{money(event.price)} <small>per ticket</small></p>
      <div className="capacity-stats">{event.joined !== undefined && <div><Users aria-hidden /><span><strong>{event.joined} joined</strong><small>People</small></span></div>}<div><Flame aria-hidden /><span><strong>{event.remaining} spots left</strong><small>Limited capacity</small></span></div></div>
      {percent !== undefined && <div className="progress-track" role="progressbar" aria-label="Booked capacity" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}><motion.span initial={{ width: reduced ? `${percent}%` : 0 }} animate={{ width: `${percent}%` }} transition={{ duration: reduced ? 0 : .45 }} /></div>}
      {open ? <Link className="pill primary full" href={`/book/${id}`}>Reserve spot <ArrowUpRight size={19} aria-hidden /></Link> : <button disabled className="pill primary full">{event.remaining ? 'Event started' : 'Sold out'}</button>}
    </aside>
  </section>
}
