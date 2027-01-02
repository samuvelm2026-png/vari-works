import AccountExtras, { useAuthOptions } from "./account/AccountExtras";
import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ErrorBanner } from "../components/ui/Primitives";
import { Mail, LockKeyhole, Eye, EyeOff, ArrowRight } from "lucide-react";
import logo from "../assets/logo.png";
import Landing from "./Landing";

export default function Login() {
  const options = useAuthOptions();
  const { login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const profile = await login({ ...form, remember: rememberMe });
      navigate(
        location.state?.from?.pathname === "/portal"
          ? "/portal" + (location.state.from.search || "")
          : profile.is_admin
            ? "/admin"
            : "/",
        { replace: true },
      );
    } catch (err) {
      setError(err.detail || "Login failed. Check your email and password.");
    } finally {
      setSubmitting(false);
    }
  };

  if (location.pathname === "/login") return <Landing options={options} />;
  return (
    <div className="vw-login split">
      <aside>
        <Link to="/login">
          <img src={logo} alt="" />
          VariWorks
        </Link>
        <div>
          <small>GST BILLING & ACCOUNTING</small>
          <h1>
            Welcome back
            <br />
            to <em>VariWorks.</em>
          </h1>
          <p>Send invoices, check payments and keep your books up to date.</p>
        </div>
        <Link to="/login">← Back to home</Link>
      </aside>
      <article>
        <section className="vl-card" aria-labelledby="login-heading">
          <h2 id="login-heading">Sign in</h2>
          {options.local_demo ? <button type="button" className="btn-secondary my-3" onClick={() => setForm({email: "studio@example.com", password: "NilaDemo#27"})}>Fill local demo login</button> : <p>Continue to your VariWorks workspace.</p>}
          <ErrorBanner message={error} />
          <form onSubmit={handleSubmit}>
            <label htmlFor="vl-email">Email address</label>
            <div className="vl-field">
              <Mail />
              <input
                id="vl-email"
                type="email"
                autoComplete="username"
                placeholder="you@company.com"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <label htmlFor="vl-password">Password</label>
            <div className="vl-field">
              <LockKeyhole />
              <input
                id="vl-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="••••••••"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </button>
            </div>
            <div className="vl-options">
              <label>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                Remember me
              </label>
              <Link to="/forgot-password" state={{ email: form.email }}>
                Forgot password?
              </Link>
            </div>
            <button
              className="vl-submit"
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
            >
              {submitting ? "Signing in…" : "Sign in"} <ArrowRight />
            </button>
          </form>
          {options.google_client_id && (
            <AccountExtras options={options} remember={rememberMe} />
          )}
          <div className="vl-new">
            New to VariWorks? <Link to="/register">Create account</Link>
          </div>
        </section>
      </article>
    </div>
  );
}
