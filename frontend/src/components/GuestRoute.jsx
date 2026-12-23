import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

/**
 * Wraps public pages (/login, /register). A signed-in user is sent onward
 * instead of seeing the login form again -- to the page they originally asked
 * for (set by <ProtectedRoute>), or `redirectTo`, or the dashboard.
 *
 * Because this reacts to `user` changing, a successful login navigates
 * automatically; the form itself doesn't need to call navigate().
 */
export default function GuestRoute({ children, redirectTo = '/' }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-200 border-t-brand-700" />
      </div>
    )
  }

  if (user) {
    const from = location.state?.from
    const target = from?.pathname ? `${from.pathname}${from.search || ''}${from.hash || ''}` : redirectTo
    return <Navigate to={target} replace />
  }

  return children
}
