import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { api, clearTokens } from '../../api/client'
import { ErrorBanner } from '../../components/ui/Primitives'
import { useAuth } from '../../context/AuthContext'
import logo from '../../assets/logo.png'
const titles = {
  'forgot-password': 'Forgot password',
  'reset-password': 'Choose a new password',
  'resend-verification': 'Resend verification email',
  'verify-email': 'Verify email',
}
export default function AccountAction({ action }) {
  const { refreshUser } = useAuth()
  const [token] = useState(() =>
    new URLSearchParams(location.hash.slice(1)).get('token'),
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState('')
  useEffect(() => {
    if (token) history.replaceState(null, '', location.pathname)
  }, [token])
  const needsEmail = ['resend-verification', 'forgot-password'].includes(action)
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await api.post(
        '/auth/' + action,
        needsEmail
          ? { email }
          : action === 'verify-email'
            ? { token }
            : { token, password },
        { useCompany: false },
      )
      if (action === 'reset-password') clearTokens()
      if (!needsEmail) await refreshUser()
      setMessage(result.message)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="auth-surface grid min-h-screen place-items-center bg-surface p-5">
      <section className="card w-full max-w-md p-8">
        <img src={logo} alt="VariWork" className="mb-5 h-12" />
        <h1 className="mb-5 text-xl font-semibold">{titles[action]}</h1>
        <ErrorBanner message={error} />
        {message ? (
          <p role="status">{message}</p>
        ) : (
          <form className="space-y-4" onSubmit={submit}>
            {needsEmail ? (
              <label className="label">
                Email
                <input
                  required
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            ) : !token ? (
              <p>Open the link in your email or request a new link.</p>
            ) : action === 'reset-password' ? (
              <label className="label">
                New VariWork password
                <input
                  className="input"
                  autoComplete="new-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            ) : (
              <p>Confirm to verify this email address.</p>
            )}
            <button
              className="btn-primary"
              aria-busy={busy} disabled={busy || (!needsEmail && !token)}
            >
              {busy
                ? 'Please wait…'
                : needsEmail
                  ? 'Send link'
                  : action === 'verify-email'
                    ? 'Verify email'
                    : 'Save password'}
            </button>
          </form>
        )}
        <Link className="mt-5 block text-sm text-brand-700" to="/login">
          Back to sign in
        </Link>
      </section>
    </main>
  )
}
