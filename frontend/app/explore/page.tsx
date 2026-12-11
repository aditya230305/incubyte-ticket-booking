import { Suspense } from 'react'
import { Explore } from '@/components/Discovery'

export default function Page() { return <Suspense fallback={<p className="shell">Loading events…</p>}><Explore /></Suspense> }
