import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { ErrorBanner } from '../components/ui/Primitives'
import logo from '../assets/logo.png'

export default function Register() {
  const { register, login } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', password: '', full_name: '', phone_number: '' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await register(form)
      await login({ email: form.email, password: form.password })
      navigate('/companies')
    } catch (err) {
      setError(err.detail || 'Registration failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-surface min-h-screen flex items-center justify-center bg-ink px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <img src={logo} alt="VariWorks logo" className="h-20 w-auto mx-auto" />
        </div>

        <form onSubmit={handleSubmit} className="card p-6 bg-white">
          <h1 className="text-lg font-bold text-slate-900 mb-1">Create your account</h1>
          <p className="text-sm text-slate-500 mb-5">Set up GST invoicing for your business.</p>

          <ErrorBanner message={error} />

          <div className="mb-4">
            <label className="label">Full name</label>
            <input className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </div>
          <div className="mb-4">
            <label className="label">Email</label>
            <input type="email" required className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="mb-4">
            <label className="label">Phone number</label>
            <input className="input" value={form.phone_number} onChange={(e) => setForm({ ...form, phone_number: e.target.value })} />
          </div>
          <div className="mb-5">
            <label className="label">Password</label>
            <input
              type="password"
              required
              minLength={8}
              className="input"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
            <p className="text-xs text-slate-400 mt-1">At least 8 characters.</p>
          </div>

          <button type="submit" aria-busy={submitting} disabled={submitting} className="btn-primary w-full">
            {submitting ? 'Creating account…' : 'Create account'}
          </button>

          <p className="text-sm text-slate-500 text-center mt-5">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-ink hover:underline">
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  )
}
