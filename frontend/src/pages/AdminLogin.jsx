import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ErrorBanner, Spinner } from '../components/ui/Primitives'
import logo from '../assets/logo.png'

export default function AdminLogin() {
  const { login, user, loading } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (loading) return <Spinner />
  if (user?.is_admin || user?.is_support) return <Navigate to={user.is_admin ? "/admin" : "/admin/tickets"} replace />

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await login({ email: email.trim(), password }, true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return <main className="auth-surface grid min-h-[100dvh] place-items-center bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700 p-5">
    <section className="w-full max-w-md rounded-2xl bg-white p-7 shadow-pop sm:p-10">
      <img src={logo} alt="VariWorks" className="mb-7 h-14 w-14 rounded-xl object-contain" />
      <h1 className="text-2xl font-semibold text-brand-950">Admin sign in</h1>
      <p className="mt-2 text-sm text-slate-600">Sign in to the VariWorks customer directory.</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        <ErrorBanner message={error} />
        <label className="label">Admin email<input autoComplete="username" required type="email" className="input mt-1.5" value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label className="label">VariWorks password<input autoComplete="current-password" required type="password" className="input mt-1.5" value={password} onChange={e => setPassword(e.target.value)} /></label>
        <button className="btn-primary w-full" aria-busy={busy} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <Link to="/signin" className="mt-5 block text-center text-sm text-brand-700">Customer sign in</Link>
    </section>
  </main>
}
