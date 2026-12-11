'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { api, type Session } from '@/lib/api'
import { useBox } from './Shell'

export function Account() {
  const { session, setSession } = useBox()
  const router = useRouter()
  const [register, setRegister] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    const credentials = Object.fromEntries(new FormData(event.currentTarget))
    try {
      if (register) await api('/auth/register', undefined, 'POST', credentials)
      setSession(await api<Session>('/auth/login', undefined, 'POST', credentials))
      const next = new URLSearchParams(window.location.search).get('next')
      router.push(next && /^\/(?:explore|tickets|admin|events\/[\w-]+|book\/[\w-]+)$/.test(next) ? next : '/explore')
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Sign-in failed.') }
    finally { lock.current = false; setBusy(false) }
  }

  return <section className="shell screen"><div className="paper account-card">
    <p className="eyebrow">Box Office account</p><h1>{session ? 'Your account' : register ? 'Create account' : 'Sign in'}</h1>
    {session ? <><p>Signed in as {session.role}.</p><button className="pill outline" onClick={() => { setSession(null); router.push('/') }}>Sign out</button></> : <>
      <form className="form-grid" onSubmit={submit}>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" minLength={8} maxLength={128} autoComplete={register ? 'new-password' : 'current-password'} required /></label>
        <button className="pill primary" disabled={busy}>{register ? 'Create account' : 'Sign in'}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="text-link" disabled={busy} onClick={() => { setError(''); setRegister(!register) }}>{register ? 'Use an existing account' : 'Create an account'}</button>
    </>}
  </div></section>
}
