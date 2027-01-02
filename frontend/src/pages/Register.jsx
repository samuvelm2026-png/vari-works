import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ErrorBanner } from "../components/ui/Primitives";
import {
  User,
  Phone,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
} from "lucide-react";
import { useAuthOptions } from "./account/AccountExtras";
import Landing from "./Landing";

export default function Register() {
  const { register, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    email: "",
    password: "",
    full_name: "",
    phone_number: "",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await register(form);
      await login({ email: form.email, password: form.password });
      navigate("/companies");
    } catch (err) {
      setError(err.detail || "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const options = useAuthOptions();
  const [visible, setVisible] = useState(false);
  const fields = [
    ["full_name", "Full name", "text", "name", "Enter your name", User],
    ["email", "Email address", "email", "email", "you@company.com", Mail],
    [
      "phone_number",
      "Phone number",
      "tel",
      "tel",
      "Enter mobile number",
      Phone,
    ],
    [
      "password",
      "Password",
      visible ? "text" : "password",
      "new-password",
      "At least 8 characters",
      LockKeyhole,
    ],
  ];
  return (
    <Landing signup options={options}>
      {() => (
        <section
          className="vl-card vl-signup"
          aria-labelledby="register-heading"
        >
          <h2 id="register-heading">Create your account</h2>
          <p>Get started with VariWorks.</p>
          <ErrorBanner message={error} />
          <form onSubmit={handleSubmit}>
            {fields.map(([name, label, type, auto, hint, Icon]) => (
              <div key={name}>
                <label htmlFor={name}>{label}</label>
                <div className="vl-field">
                  <Icon />
                  <input
                    id={name}
                    type={type}
                    autoComplete={auto}
                    placeholder={hint}
                    required={name === "email" || name === "password"}
                    minLength={name === "password" ? 8 : undefined}
                    value={form[name]}
                    onChange={(e) =>
                      setForm({ ...form, [name]: e.target.value })
                    }
                  />
                  {name === "password" && (
                    <button
                      type="button"
                      aria-label={visible ? "Hide password" : "Show password"}
                      onClick={() => setVisible(!visible)}
                    >
                      {visible ? <EyeOff /> : <Eye />}
                    </button>
                  )}
                </div>
              </div>
            ))}
            <button
              type="submit"
              aria-busy={submitting}
              disabled={submitting}
              className="vl-submit"
            >
              {submitting ? "Creating account…" : "Create account"}{" "}
              <ArrowRight />
            </button>
          </form>
          <div className="vl-new">
            Already have an account? <Link to="/signin">Sign in</Link>
          </div>
        </section>
      )}
    </Landing>
  );
}
