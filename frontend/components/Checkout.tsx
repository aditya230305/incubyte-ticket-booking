'use client'

import Link from 'next/link'
import { ArrowLeft, ArrowRight, CalendarPlus, Check, Minus, Plus, QrCode } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { dateLabel, type Event, isOpen, money, timeLabel } from '@/data/events'
import { api, type Booking } from '@/lib/api'
import { MissingEvent, useEvent } from './EventDetails'
import { useBox } from './Shell'

type Receipt = { id: string; event: Event; quantity: number; total: number }
const steps = ['Tickets', 'Attendee', 'Review', 'Confirmation']

export function BookingStepper({ step }: { step: number }) {
  return <ol className="booking-steps" aria-label="Booking progress">{steps.map((label, index) => <li key={label} aria-current={step === index ? 'step' : undefined} data-complete={index < step}><span>{index < step ? <Check size={15} aria-hidden /> : index + 1}</span>{label}</li>)}</ol>
}

export function addToCalendar(event: Event) {
  const timestamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, match => `\\${match}`)
  const start = new Date(event.date)
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Box Office//Event//EN', 'BEGIN:VEVENT',
    `UID:${event.id}@box-office`, `DTSTAMP:${timestamp(new Date())}`, `DTSTART:${timestamp(start)}`,
    `SUMMARY:${escape(event.title)}`, `LOCATION:${escape(event.venue)}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'box-office-event.ics'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function Checkout({ id }: { id: string }) {
  const { event, loading, session } = useEvent(id)
  const { addDemo, refresh } = useBox()
  const [step, setStep] = useState(0)
  const [quantity, setQuantity] = useState(1)
  const [attendee, setAttendee] = useState({ name: '', email: '' })
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const reduced = useReducedMotion()

  useEffect(() => { if (step) heading.current?.focus() }, [step])

  function go(next: number) { setError(''); setStep(next) }
  const display = receipt?.event ?? event
  if (!display) return <MissingEvent loading={loading} />
  const current = display
  if (!current.sample && !session && !receipt) {
    return <section className="shell screen"><div className="paper"><h1>Sign in to reserve</h1>
      <p>Sign in or create an account to book {current.title}.</p>
      <Link className="pill primary" href={`/account?next=${encodeURIComponent(`/book/${id}`)}`}>Sign in <ArrowRight size={18} aria-hidden /></Link>
    </div></section>
  }
  const valid = isOpen(current) && quantity <= current.remaining && Number.isInteger(quantity) && quantity > 0

  async function confirm() {
    if (lock.current || !valid) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      if (current.sample) {
        const confirmed = addDemo(current, quantity)
        setReceipt({ id: confirmed.id, event: current, quantity, total: quantity * current.price })
      } else {
        if (!session) throw new Error('Sign in to reserve this event.')
        const booking = await api<Booking>(`/events/${id}/book`, session.access_token, 'POST', { tickets: quantity })
        setReceipt({ id: String(booking.id), event: current, quantity: booking.tickets, total: Number(booking.total_price) })
        void refresh()
      }
      go(3)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Booking could not be completed.')
      void refresh()
    } finally { lock.current = false; setBusy(false) }
  }

  return <section className="shell screen checkout-shell">
    <Link className="text-link" href={`/events/${id}`}><ArrowLeft size={16} aria-hidden /> Event details</Link>
    <div className="section-heading"><div><p className="eyebrow">{current.sample ? 'Sample checkout' : 'Ticket checkout'}</p><h1>{current.title}</h1></div></div>
    <BookingStepper step={step} />
    <div className="checkout-grid">
      <motion.section className="paper checkout-panel" key={step} initial={{ opacity: reduced ? 1 : 0, y: reduced ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : .2 }}>
        <h2 ref={heading} tabIndex={-1}>{['Choose tickets', 'Attendee details', 'Review your order', 'Booking confirmed'][step]}</h2>
        {step === 0 && <>
          <div className="ticket-option"><div><strong>General admission</strong><p>{money(current.price)} per ticket</p></div><span className="tag">✦ {current.remaining ? 'Limited seats' : 'Sold out'}</span></div>
          <p role="status">{current.remaining} spots available</p>
          <div className="quantity"><button className="icon-button" aria-label="Remove one ticket" disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)}><Minus size={18} aria-hidden /></button><output aria-live="polite">{quantity}</output><button className="icon-button" aria-label="Add one ticket" disabled={!isOpen(current) || quantity >= current.remaining} onClick={() => setQuantity(quantity + 1)}><Plus size={18} aria-hidden /></button></div>
          {!isOpen(current) && <p role="status">{current.remaining ? 'This event has started.' : 'This event is sold out.'}</p>}
          <button className="pill primary" disabled={!valid} onClick={() => go(1)}>Continue <ArrowRight size={18} aria-hidden /></button>
        </>}
        {step === 1 && <form className="form-grid" onSubmit={action => {
          action.preventDefault()
          if (attendee.name.trim().length < 2) { setError('Enter your full name.'); return }
          go(2)
        }}>
          <label>Full name<input autoComplete="name" required minLength={2} maxLength={100} value={attendee.name} onChange={action => setAttendee({ ...attendee, name: action.target.value })} /></label>
          <label>Email address<input required type="email" autoComplete="email" maxLength={254} value={attendee.email} onChange={action => setAttendee({ ...attendee, email: action.target.value })} /></label>
          <div className="actions"><button type="button" className="pill outline" onClick={() => go(0)}>Back</button><button className="pill primary">Review order <ArrowRight size={18} aria-hidden /></button></div>
        </form>}
        {step === 2 && <>
          <p><strong>{attendee.name.trim()}</strong><br />{attendee.email}</p>
          <div className="payment-note"><strong>Mock payment</strong><p>No card details are collected and no money is charged.</p></div>
          {!valid && <p role="alert">Availability changed. Go back and adjust your tickets.</p>}
          <div className="actions"><button className="pill outline" disabled={busy} onClick={() => go(valid ? 1 : 0)}>Back</button><button className="pill primary" disabled={busy || !valid} onClick={confirm}>{busy ? 'Confirming…' : 'Confirm booking'} <ArrowRight size={18} aria-hidden /></button></div>
        </>}
        {step === 3 && receipt && <>
          <article className="ticket-receipt"><QrCode size={62} aria-hidden /><div><small>QR placeholder</small><h3>{receipt.event.title}</h3><p>{dateLabel(receipt.event.date)} · {timeLabel(receipt.event.date)} IST</p><p>Ticket ID: {receipt.id}</p></div></article>
          <div className="actions"><button className="pill outline" onClick={() => addToCalendar(receipt.event)}><CalendarPlus size={18} aria-hidden /> Add to calendar</button><Link className="pill primary" href="/tickets">My Tickets <ArrowRight size={18} aria-hidden /></Link></div>
        </>}
        {error && <p role="alert" className="error">{error}</p>}
      </motion.section>
      <aside className="paper order-summary"><h2>Order summary</h2><p>{current.venue}<br />{dateLabel(current.date)} · {timeLabel(current.date)} IST</p><dl><div><dt>General admission × {receipt?.quantity ?? quantity}</dt><dd>{money(receipt?.total ?? quantity * current.price)}</dd></div><div><dt>Total</dt><dd>{money(receipt?.total ?? quantity * current.price)}</dd></div></dl></aside>
    </div>
  </section>
}
