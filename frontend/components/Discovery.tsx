'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowDown, ArrowRight, ArrowUpRight, CalendarDays, Heart, SlidersHorizontal } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { categories, dateLabel, type Event, money, photos, timeLabel } from '@/data/events'
import { BottomBar, useBox } from './Shell'

const slides = [
  { lines: ['Your city is', 'a'], accent: 'pulse.', image: photos.hero },
  { lines: ['Feel the', 'live'], accent: 'sound.', image: photos.music },
  { lines: ['Make a', 'night'], accent: 'of it.', image: photos.night },
]

export function StatsStrip() {
  const { events, saved } = useBox()
  const now = Date.now()
  const today = new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })
  const stats = [
    { title: 'Tonight', count: events.filter(event => new Date(event.date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) === today).length, href: '/explore?when=tonight' },
    { title: 'This week', count: events.filter(event => Date.parse(event.date) <= now + 604800000).length, href: '/explore?when=week' },
    { title: 'Saved', count: saved.length, href: '/tickets?tab=saved' },
  ]
  return <div className="stats-strip">{stats.map(stat => <Link key={stat.title} href={stat.href}>
    <span>{stat.title}</span><strong>{String(stat.count).padStart(2, '0')}</strong><ArrowUpRight size={16} aria-hidden />
  </Link>)}</div>
}

export function Landing() {
  const { events, loading, error, refresh } = useBox()
  const [slide, setSlide] = useState(0)
  const reduced = useReducedMotion()
  const selected = slides[slide]
  return <>
    <section className="hero">
      <AnimatePresence initial={false}>
        <motion.div className="hero-image" key={selected.image} initial={{ opacity: reduced ? 1 : 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : .35 }}>
          <Image src={selected.image} alt="" fill priority sizes="100vw" />
        </motion.div>
      </AnimatePresence>
      <div className="hero-shade" />
      <div className="hero-watermark" aria-hidden>BOX OFFICE</div>
      <div className="shell hero-inner">
        <div className="poster-tags"><span>✦ Box Office</span><span>✦ Live events</span></div>
        <div className="hero-copy">
          <h1>{selected.lines[0]}<br />{selected.lines[1]} <em>{selected.accent}</em></h1>
          <p>Discover the best events, hidden gems and unforgettable nights out.</p>
          <Link className="pill primary" href="/explore">Enter the scene <ArrowUpRight size={20} aria-hidden /></Link>
        </div>
        <div className="hero-footer">
          <div className="dots" aria-label="Featured slides">{slides.map((item, index) => <button key={item.accent} type="button" aria-label={`Show slide ${index + 1}`} aria-pressed={index === slide} onClick={() => setSlide(index)} />)}</div>
          <a href="#discover">Discover <ArrowDown size={16} aria-hidden /></a>
        </div>
      </div>
    </section>
    <section className="shell screen" id="discover" aria-labelledby="upcoming-events">
      <div className="section-heading"><div><p className="eyebrow">Live catalog</p><h2 id="upcoming-events">Upcoming events</h2></div><Link className="text-link" href="/explore">Search and filter <ArrowUpRight size={17} aria-hidden /></Link></div>
      {error && <p className="error" role="alert">{error} <button onClick={() => void refresh()}>Retry</button></p>}
      {loading && !events.length && <p role="status">Loading events…</p>}
      {!loading && !error && !events.length && <p>No upcoming events are scheduled yet.</p>}
      <div className="event-grid">{events.map((event, index) => <EventCard key={event.id} event={event} index={index} />)}</div>
    </section>
    <section className="shell discover" id="categories">
      <div className="section-heading"><div><p className="eyebrow">Find your next night</p><h2>Discover</h2></div><Link className="text-link" href="/explore">All events <ArrowUpRight size={17} aria-hidden /></Link></div>
      <div className="category-stack">{categories.map((category, index) => <Link className={`category-row ${category.key === 'Music' ? 'featured-category' : ''}`} href={`/explore?category=${category.key}`} key={category.key}>
        <span>{category.title}</span><span className="category-arrow"><ArrowRight aria-hidden /></span>
        <span className={`category-photo angle-${index % 2}`}><Image src={category.image} alt="" fill sizes="(max-width: 640px) 32vw, 270px" /></span>
      </Link>)}</div>
      <StatsStrip />
    </section>
    <BottomBar />
  </>
}

export function CategoryTabs({ value, change }: { value: string; change: (value: string) => void }) {
  const choices = ['All events', 'Music', 'Art', 'Night', 'Workshops', 'Markets', 'Other']
  return <div className="category-tabs" role="group" aria-label="Filter by category">
    {choices.map(choice => <button key={choice} type="button" aria-pressed={value === choice} onClick={() => change(choice)}>
      {choice}{value === choice && <motion.span className="tab-dot" layoutId="active-category" aria-hidden />}
    </button>)}
  </div>
}

export function EventCard({ event, index = 0 }: { event: Event; index?: number }) {
  const { saved, toggleSave } = useBox()
  const reduced = useReducedMotion()
  const selected = saved.includes(event.id)
  return <motion.article layout={!reduced} initial={{ opacity: reduced ? 1 : 0, y: reduced ? 0 : 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced ? 0 : .25, delay: reduced ? 0 : Math.min(index, 5) * .035 }} className="event-card">
    <Link href={`/events/${event.id}`} className="event-image-link">
      <Image src={event.image} alt="" fill sizes="(max-width: 640px) 49vw, (max-width: 1000px) 33vw, 25vw" />
      <div className="event-overlay" />
      <div className="event-card-copy"><p>{event.type}</p><h2>{event.title}</h2><span><CalendarDays size={15} aria-hidden />{dateLabel(event.date)} · {timeLabel(event.date)}</span></div>
    </Link>
    <button type="button" className="save-button icon-button" aria-label={`${selected ? 'Remove saved event' : 'Save event'}: ${event.title}`} aria-pressed={selected} onClick={() => toggleSave(event.id)}><Heart size={18} fill={selected ? 'currentColor' : 'none'} aria-hidden /></button>
    <span className="card-price">{event.remaining ? money(event.price) : 'Sold out'}</span>
  </motion.article>
}

export function Explore() {
  const params = useSearchParams()
  const { events, session, loading, error, refresh, city } = useBox()
  const [selected, setSelected] = useState<string | null>(null)
  const [search, setSearch] = useState<string | null>(null)
  const [sort, setSort] = useState('date')
  const [advanced, setAdvanced] = useState(false)
  const [filter, setFilter] = useState({ venue: '', from: '', to: '', min: '', max: '' })
  const category = selected ?? params.get('category') ?? 'All events'
  const query = search ?? params.get('q') ?? ''
  const when = params.get('when')
  const urlFilters = params.toString()
  useEffect(() => {
    setSelected(null)
    setSearch(null)
  }, [urlFilters])
  const now = Date.now()
  const indiaDay = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const visible = events.filter(event => {
    const date = new Date(event.date)
    return (!event.city || event.city === city)
      && (category === 'All events' || event.category === category)
      && [event.title, event.venue, event.type].some(value => value.toLowerCase().includes(query.trim().toLowerCase()))
      && event.venue.toLowerCase().includes(filter.venue.trim().toLowerCase())
      && (!filter.from || indiaDay(date) >= filter.from) && (!filter.to || indiaDay(date) <= filter.to)
      && (!filter.min || event.price >= Number(filter.min)) && (!filter.max || event.price <= Number(filter.max))
      && (when !== 'week' || date.getTime() <= now + 604800000)
      && (when !== 'tonight' || indiaDay(date) === indiaDay(new Date(now)))
  }).sort((a, b) => sort === 'popularity' ? (b.joined ?? 0) - (a.joined ?? 0) || Date.parse(a.date) - Date.parse(b.date) : Date.parse(a.date) - Date.parse(b.date))
  return <section className="shell screen">
    <div className="section-heading"><div><p className="eyebrow">{when === 'tonight' ? 'Tonight' : when === 'week' ? 'This week' : 'Upcoming events'}</p><h1>Explore</h1></div>
      {!session && <Link className="pill outline" href="/account">Sign in to book <ArrowUpRight size={17} aria-hidden /></Link>}</div>
    <CategoryTabs value={category} change={setSelected} />
    <div className="filters"><label>Search<input value={query} onChange={event => setSearch(event.target.value)} placeholder="Event, venue, or category" type="search" /></label><label>Sort by<select value={sort} onChange={event => setSort(event.target.value)}><option value="date">Date</option><option value="popularity">Popularity</option></select></label><button className="pill outline" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}><SlidersHorizontal size={16} aria-hidden /> Filters</button></div>
    {advanced && <div className="filter-panel">
      {([['venue', 'Venue', 'text'], ['from', 'From', 'date'], ['to', 'To', 'date'], ['min', 'Min price', 'number'], ['max', 'Max price', 'number']] as const).map(([key, label, type]) => <label key={key}>{label}<input type={type} min={type === 'number' ? 0 : undefined} value={filter[key]} onChange={event => setFilter({ ...filter, [key]: event.target.value })} /></label>)}
    </div>}
    {error && <p className="error" role="alert">{error} <button onClick={() => void refresh()}>Retry</button></p>}
    {loading && <p role="status">Loading events…</p>}
    {!loading && !error && !visible.length && <div className="paper"><h2>No events found</h2><p>Try a different search or category.</p><Link className="text-link" href="/explore" onClick={() => { setSelected('All events'); setSearch(''); setFilter({ venue: '', from: '', to: '', min: '', max: '' }) }}>Clear filters <ArrowRight size={16} aria-hidden /></Link></div>}
    <div className="event-grid">{visible.map((event, index) => <EventCard key={event.id} event={event} index={index} />)}</div>
    <BottomBar home />
  </section>
}
