import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, setTokens } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { ErrorBanner } from "../../components/ui/Primitives";

export function useAuthOptions() {
  const [options, setOptions] = useState({});
  useEffect(() => {
    api
      .get("/auth/options", { useCompany: false })
      .then(setOptions)
      .catch(() => setOptions({ unavailable: true }));
  }, []);
  return options;
}
let googleScript;
function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!googleScript)
    googleScript = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = resolve;
      script.onerror = () => {
        googleScript = null;
        script.remove();
        reject(new Error("Google sign-in unavailable"));
      };
      document.head.appendChild(script);
    });
  return googleScript;
}
export default function AccountExtras({ options, remember }) {
  const { refreshUser } = useAuth(),
    navigate = useNavigate();
  const el = useRef(null),
    latest = useRef(null);
  const [credential, setCredential] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  async function authenticate(token, knownPassword) {
    setError("");
    try {
      const data = await api.post(
        "/auth/google",
        { credential: token, password: knownPassword || null },
        { useCompany: false },
      );
      setTokens(data, remember);
      if (!(await refreshUser())) throw new Error("Please sign in again");
      navigate("/", { replace: true });
    } catch (e) {
      if (e.status === 409) setCredential(token);
      setError(e.message);
    }
  }
  latest.current = authenticate;
  useEffect(() => {
    let active = true;
    if (options.google_client_id)
      loadGoogle()
        .then(() => {
          if (!active || !el.current) return;
          window.google.accounts.id.initialize({
            client_id: options.google_client_id,
            callback: (r) => latest.current(r.credential),
          });
          window.google.accounts.id.renderButton(el.current, {
            theme: "outline",
            size: "large",
            text: "continue_with",
            width: Math.min(
              400,
              Math.floor(el.current.getBoundingClientRect().width),
            ),
          });
          setReady(true);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
    };
  }, [options.google_client_id]);
  return (
    <div className="mt-4 space-y-3">
      <div className="flex items-center gap-3 text-xs text-slate-500">
        <span className="flex-1 border-t" />
        or
        <span className="flex-1 border-t" />
      </div>
      <div ref={el} className="vl-google" />
      {!ready && (
        <div className="text-center">
          <button type="button" disabled className="btn-secondary w-full">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.09-1.92 3.28-4.74 3.28-8.09Z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.05-3.71 1.05-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23Z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.15a11 11 0 0 0 0 9.86Z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.56 10.56 0 0 0 12 1a11 11 0 0 0-9.85 6.07l3.69 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
              />
            </svg>
            Continue with Google
          </button>
          <p role="status" className="mt-1.5 text-xs text-slate-500">
            {error || options.unavailable
              ? "Google sign-in is currently unavailable."
              : options.google_client_id === "" ||
                  options.google_client_id === null
                ? "Google sign-in has not been configured for this workspace."
                : "Loading sign-in options…"}
          </p>
        </div>
      )}
      <ErrorBanner message={error} />
      {credential && (
        <>
          <label className="label">
            Confirm existing VariWork password
            <input
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => authenticate(credential, password)}
          >
            Link Google account
          </button>
        </>
      )}
      {options.mail && credential && (
        <Link
          className="block text-center text-sm text-brand-700"
          to="/resend-verification"
        >
          Resend verification email
        </Link>
      )}
    </div>
  );
}
