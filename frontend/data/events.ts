export type Category = 'Music' | 'Art' | 'Night' | 'Workshops' | 'Markets' | 'Other'
export type Artist = { name: string; role: string }
export type Event = {
  id: string; code?: string; title: string; type: string; category: Category; date: string; time?: string;
  venue: string; city?: string; coords?: [number, number]; description?: string;
  lineup: Artist[]; price: number; capacity?: number; joined?: number; remaining: number;
  image: string; sample?: boolean;
}

export const photos = {
  hero: '/placeholders/hero.jpg',
  music: '/placeholders/music.jpg',
  night: '/placeholders/night.jpg',
  art: '/placeholders/art.jpg',
  workshop: '/placeholders/workshop.jpg',
  market: '/placeholders/market.jpg',
}

export const categories = [
  { key: 'Art', title: 'Art openings', image: photos.art },
  { key: 'Music', title: 'Live music', image: photos.music },
  { key: 'Workshops', title: 'Workshops', image: photos.workshop },
  { key: 'Night', title: 'Nightlife', image: photos.night },
  { key: 'Markets', title: 'Street markets', image: photos.market },
] as const

const sampleDate = (days: number) => {
  const date = new Date()
  date.setUTCHours(15, 30, 0, 0)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString()
}

const examples: Array<Pick<Event, 'id' | 'title' | 'type' | 'category' | 'venue' | 'price' | 'image' | 'description'>> = [
  { id: 'sample-open-air', title: 'Open Air Pulse', type: 'Outdoor music stage', category: 'Music', venue: 'Eastside Grounds', price: 650, image: photos.hero, description: 'An open-air evening of live sets, deep grooves, and late-night rhythm under warm stage lights.' },
  { id: 'sample-echoes', title: 'Midnight Echoes', type: 'Live vocal set', category: 'Music', venue: 'Studio 19', price: 450, image: photos.night, description: 'Close to the stage, with intimate vocals and a set made for the late hours.' },
  { id: 'sample-frequency', title: 'Night Frequencies', type: 'Warehouse session', category: 'Night', venue: 'The Foundry', price: 700, image: photos.music, description: 'A warehouse session for curious ears, with electronic sets and a late finish.' },
  { id: 'sample-afterimage', title: 'Afterimage', type: 'Gallery opening', category: 'Art', venue: 'Blockhouse Gallery', price: 250, image: photos.art, description: 'An evening walk through light, texture, and new work in a small gallery.' },
  { id: 'sample-sound', title: 'Make Some Noise', type: 'Hands-on workshop', category: 'Workshops', venue: 'Open Studio', price: 400, image: photos.workshop, description: 'Experiment with recording and sound design in a hands-on studio session.' },
  { id: 'sample-market', title: 'After Hours Market', type: 'Street market', category: 'Markets', venue: 'Mill Courtyard', price: 150, image: photos.market, description: 'Independent makers, street food, and records after sunset.' },
]

export const sampleEvents: Event[] = examples.map((event, index) => ({
  ...event, date: sampleDate(index + 1), city: 'Delhi NCR', sample: true,
  joined: 214 - index * 9, remaining: index === 5 ? 0 : 38 + index * 3,
  capacity: 214 - index * 9 + (index === 5 ? 0 : 38 + index * 3),
  lineup: index < 3 ? [{ name: 'Aarav Vale', role: 'Live set' }, { name: 'Theo Maren', role: 'Opening set' }] : [],
}))

export const money = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount)
const zone = { timeZone: 'Asia/Kolkata' }
export const dateLabel = (value: string) => new Intl.DateTimeFormat('en-GB', { ...zone, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value))
export const timeLabel = (value: string) => new Intl.DateTimeFormat('en-GB', { ...zone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value))
export const isOpen = (event: Event) => event.remaining > 0 && Date.parse(event.date) > Date.now()
