import { useLocation } from "react-router-dom";
import AccountExtras, { useAuthOptions } from "./account/AccountExtras";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ErrorBanner } from "../components/ui/Primitives";
import {
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  X,
  Menu,
} from "lucide-react";
import { useRef } from "react";
import wallet from "../assets/login-wallet.webp";
import "./login.css";
import logo from "../assets/logo.png";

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

  const [topic, setTopic] = useState("");
  const dialog = useRef(null);
  const show = (name) => {
    setTopic(name);
    dialog.current.showModal();
  };
  const topics = {
    Features: [
      ["Invoicing", "Create GST invoices, print them or download A4 PDFs."],
      ["Payments", "Record collections and see outstanding balances."],
      ["Expenses", "Track business expenses and compare them with purchases."],
    ],
    "GST tools": [
      [
        "GST returns",
        "Review return summaries for the selected company and period.",
      ],
      [
        "ITC reconciliation",
        "Compare purchase records with an uploaded GSTR-2B file.",
      ],
      [
        "Compliance calendar",
        "Check upcoming GST deadlines for the selected company.",
      ],
    ],
    "Help centre": [
      [
        "First time here?",
        "Choose Create account to register. After signing in, open Companies to set up your business.",
      ],
      [
        "Can’t sign in?",
        options.mail
          ? "Use Forgot password to request a reset link."
          : "Contact your workspace administrator for help restoring access.",
      ],
      [
        "Google sign-in",
        "Use Continue with Google if your workspace has enabled this option.",
      ],
    ],
    "Privacy policy": [
      [
        "Workspace privacy",
        "The browser stores your sign-in session on this device. Remember me keeps the session across browser restarts. Sign out when using a shared device.",
      ],
      [
        "Full policy",
        "Contact your workspace administrator for the applicable privacy policy and data requests.",
      ],
    ],
    "Terms of use": [
      [
        "Workspace access",
        "Use an account and company records you are authorised to access.",
      ],
      [
        "Full terms",
        "Contact your workspace administrator for the terms that apply to your organisation.",
      ],
    ],
  };
  const navigation = Object.keys(topics).slice(0, 3);
  const legal = {
    "Privacy policy": import.meta.env.VITE_PRIVACY_URL,
    "Terms of use": import.meta.env.VITE_TERMS_URL,
  };
  return (
    <div className="vw-login">
      <header>
        <div className="vl-bar">
          <Link className="vl-brand" to="/login">
            <img src={logo} alt="" />
            VariWorks
          </Link>
          <nav aria-label="Product">
            {navigation.map((n, i) => (
              <button key={n} onClick={() => show(n)}>
                {n}
                {i < 2 && <ChevronDown />}
              </button>
            ))}
          </nav>
          <Link className="vl-register" to="/register">
            Create account <ArrowUpRight />
          </Link>
          <button
            className="vl-menu"
            aria-label="Menu"
            onClick={() => show("Menu")}
          >
            <Menu />
          </button>
        </div>
      </header>
      <main>
        <div className="vl-hero">
          <h1>
            Your invoices.
            <br />
            <span>Your cash flow.</span>
          </h1>
          <p>
            Create GST invoices, track payments and manage expenses in one
            place.
          </p>
          <img src={wallet} alt="" width="826" height="496" />
        </div>
        <section className="vl-card" aria-labelledby="login-heading">
          <h2 id="login-heading">Welcome back</h2>
          <p>Sign in to your VariWorks account</p>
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
              {options.mail ? (
                <Link to="/forgot-password">Forgot password?</Link>
              ) : (
                <button type="button" onClick={() => show("Help centre")}>
                  Forgot password?
                </button>
              )}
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
          <AccountExtras options={options} remember={rememberMe} />
          <div className="vl-new">
            New to VariWorks? <Link to="/register">Create account</Link>
          </div>
        </section>
      </main>
      <footer>
        <div className="vl-bar">
          <span>© {new Date().getFullYear()} VariWorks</span>
          {Object.entries(legal).map(([title, url]) =>
            url ? (
              <a key={title} href={url}>
                {title}
              </a>
            ) : (
              <button key={title} onClick={() => show(title)}>
                {title}
              </button>
            ),
          )}
          <Link to="/admin/login">Admin sign in</Link>
        </div>
      </footer>
      <dialog
        ref={dialog}
        aria-labelledby="vl-topic"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <article>
          <button
            className="vl-close"
            aria-label="Close"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
          <h2 id="vl-topic">{topic}</h2>
          {topic === "Menu"
            ? navigation.map((n) => (
                <button className="vl-item" key={n} onClick={() => setTopic(n)}>
                  {n}
                  <ArrowRight />
                </button>
              ))
            : topics[topic]?.map(([title, text]) => (
                <div key={title}>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
          {topic === "Help centre" && options.mail && (
            <Link className="vl-item" to="/resend-verification">
              Resend verification email
            </Link>
          )}
        </article>
      </dialog>
    </div>
  );
}
