'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, MapPin, Search, UserRound } from 'lucide-react'
import { MotionConfig } from 'framer-motion'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react'
import { ApiError, api, type ApiEvent, type Booking, fromApi, type Session } from '@/lib/api'
import { type Event, sampleEvents } from '@/data/events'

export type DemoTicket = { id: string; event: Event; quantity: number }
type Box = {
  session: Session | null; ready: boolean; events: Event[]; examples: Event[]; loading: boolean; error: string;
  setSession: (session: Session | null) => void; refresh: () => Promise<void>; saved: string[];
  toggleSave: (id: string) => void; demoTickets: DemoTicket[]; addDemo: (event: Event, quantity: number) => DemoTicket;
  city: string; setCity: (city: string) => void; bookings: Booking[]; refreshBookings: () => Promise<void>;
}
const Context = createContext<Box | null>(null)
export const useBox = () => {
  const box = useContext(Context)
  if (!box) throw new Error('Box Office context is unavailable.')
  return box
}
function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback } catch { return fallback }
}

export function BoxProvider({ children }: { children: ReactNode }) {
  const [session, setCurrent] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [live, setLive] = useState<Event[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<string[]>([])
  const [demoTickets, setDemoTickets] = useState<DemoTicket[]>([])
  const [city, setCityState] = useState('Delhi NCR')
  const [bookings, setBookings] = useState<Booking[]>([])

  const setSession = useCallback((value: Session | null) => {
    if (value) sessionStorage.setItem('box-session', JSON.stringify(value))
    else sessionStorage.removeItem('box-session')
    setLive([])
    setBookings([])
    setCurrent(value)
  }, [])

  useEffect(() => {
    try { setCurrent(JSON.parse(sessionStorage.getItem('box-session') || 'null')) } catch {}
    setSaved(read('box-saved', []))
    setDemoTickets(read('box-demo-tickets', []))
    setCityState(read('box-city', 'Delhi NCR'))
    setReady(true)
  }, [])

  const refresh = useCallback(async () => {
    if (!session) return
    setLoading(true)
    setError('')
    try { setLive((await api<ApiEvent[]>('/events', session.access_token)).map(fromApi)) }
    catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) setSession(null)
      else setError(failure instanceof Error ? failure.message : 'Events could not load.')
    } finally { setLoading(false) }
  }, [session, setSession])

  const refreshBookings = useCallback(async () => {
    if (!session) return
    try { setBookings(await api<Booking[]>('/bookings/me', session.access_token)) }
    catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) setSession(null)
      else throw failure
    }
  }, [session, setSession])

  useEffect(() => { void refresh() }, [refresh])

  function toggleSave(id: string) {
    setSaved(previous => {
      const next = previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id]
      localStorage.setItem('box-saved', JSON.stringify(next))
      return next
    })
  }

  function addDemo(event: Event, quantity: number) {
    const ticket = { id: crypto.randomUUID(), event, quantity }
    setDemoTickets(previous => {
      const next = [...previous, ticket]
      localStorage.setItem('box-demo-tickets', JSON.stringify(next))
      return next
    })
    return ticket
  }

  function setCity(value: string) {
    localStorage.setItem('box-city', JSON.stringify(value))
    setCityState(value)
  }

  const demos = sampleEvents.map(event => ({
    ...event, remaining: Math.max(0, event.remaining - demoTickets.filter(ticket => ticket.event.id === event.id).reduce((count, ticket) => count + ticket.quantity, 0)),
  }))

  return <Context.Provider value={{ session, ready, events: session ? live : demos, examples: demos, loading, error, setSession, refresh, saved, toggleSave, demoTickets, addDemo, city, setCity, bookings, refreshBookings }}>
    <MotionConfig reducedMotion="user">{children}</MotionConfig>
  </Context.Provider>
}

export function Header() {
  const { session, city, setCity } = useBox()
  return <header className="site-header"><div className="shell header-inner">
    <Link href="/" className="wordmark" aria-label="Box Office home"><span>BOX</span> OFFICE<span className="wordmark-dot">.</span></Link>
    <nav aria-label="Main navigation"><Link href="/explore">Explore</Link><Link href="/tickets">My Tickets</Link>{session?.role === 'admin' && <Link href="/admin">Manage</Link>}</nav>
    <div className="header-actions"><label className="location"><MapPin size={16} aria-hidden /><span className="sr-only">City</span><select value={city} onChange={event => setCity(event.target.value)}><option>Delhi NCR</option><option>Mumbai</option><option>Bengaluru</option></select></label>
      <Link href="/account" className="icon-button account-icon" aria-label={session ? 'Your account' : 'Sign in'}><UserRound size={19} aria-hidden /></Link></div>
  </div></header>
}

export function BottomBar({ home = false }: { home?: boolean }) {
  const router = useRouter()
  return <div className="floating"><form role="search" onSubmit={event => {
    event.preventDefault()
    const value = String(new FormData(event.currentTarget).get('query') || '').trim()
    router.push(value ? `/explore?q=${encodeURIComponent(value)}` : '/explore')
  }}><Search size={17} aria-hidden /><input name="query" aria-label="Search events" placeholder="Search events" /></form>
    <Link href={home ? '/' : '/explore'}>{home ? 'Home' : 'Explore'} <ArrowUpRight size={17} aria-hidden /></Link></div>
}
