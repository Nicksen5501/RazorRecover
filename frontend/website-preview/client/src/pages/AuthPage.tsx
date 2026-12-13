import { FormEvent, useState } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, UserRound } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Logo } from "@/components/Logo";
import { api, setAuthToken } from "@/lib/api";
import "./AuthPage.css";

export default function AuthPage({ mode = "login" }: { mode?: "login" | "register" }) {
  const [, navigate] = useLocation();
  const [isLogin, setIsLogin] = useState(mode === "login");
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const validateSignup = (): string | null => {
    const trimmedUsername = username.trim();
    if (!trimmedUsername || trimmedUsername.length < 3 || trimmedUsername.length > 50) {
      return "Username must be between 3 and 50 characters.";
    }
    if (!/^[a-zA-Z0-9_.-]+$/.test(trimmedUsername)) {
      return "Username contains invalid characters.";
    }
    const trimmedEmail = email.trim();
    if (!/^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$/.test(trimmedEmail)) {
      return "Invalid email format.";
    }
    if (password.length < 8) {
      return "Password must be at least 8 characters.";
    }
    if (!/[A-Z]/.test(password)) {
      return "Password must contain at least one uppercase letter.";
    }
    if (!/[a-z]/.test(password)) {
      return "Password must contain at least one lowercase letter.";
    }
    if (!/[0-9]/.test(password)) {
      return "Password must contain at least one number.";
    }
    if (password !== confirmPassword) {
      return "Passwords do not match.";
    }
    return null;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!isLogin) {
      const clientValError = validateSignup();
      if (clientValError) {
        setError(clientValError);
        return;
      }
    }

    setLoading(true);

    try {
      if (!isLogin) {
        // Step 1: Sign Up (Stores user in PostgreSQL database)
        await api.signup({
          username: username.trim(),
          email: email.trim(),
          password,
          confirmPassword,
        });

        // Auto-login after successful signup
        const loginRes = await api.login({
          username_or_email: email.trim(),
          password,
        });

        if (loginRes.access_token) {
          setAuthToken(loginRes.access_token);
        }
        sessionStorage.removeItem("razorrecover-preview");
        window.location.assign("/app/overview");
      } else {
        // Step 2: Sign In (Authenticates user against PostgreSQL database)
        const loginRes = await api.login({
          username_or_email: email.trim(),
          password,
        });

        if (loginRes.access_token) {
          setAuthToken(loginRes.access_token);
        }
        sessionStorage.removeItem("razorrecover-preview");
        window.location.assign("/app/overview");
      }
    } catch (err: any) {
      setError(err.message || "An unexpected authentication error occurred.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-screen">
      <div className="auth-shards" aria-hidden="true">
        {Array.from({ length: 30 }, (_, i) => (
          <i key={i} style={{ "--i": i } as React.CSSProperties} />
        ))}
      </div>
      <div className="auth-topbar">
        <Link href="/" className="auth-brand">
          <Logo />
        </Link>
        <Link href="/" className="auth-back">
          ← Return to site
        </Link>
      </div>

      <section className="auth-layout">
        <div className="auth-intro">
          <div className="auth-kicker">
            <span /> PRIVATE OPERATOR ACCESS
          </div>
          <h1>
            {isLogin ? (
              <>
                Welcome
                <br />
                <em>back.</em>
              </>
            ) : (
              <>
                Build your
                <br />
                <em>recovery layer.</em>
              </>
            )}
          </h1>
          <p>
            {isLogin
              ? "Enter the control center and follow every signal before the recovery window closes."
              : "Create a workspace for explainable recovery decisions, bounded actions, and cleaner revenue operations."}
          </p>
          <div className="auth-proof">
            <ShieldCheck size={15} />
            <span>
              Encrypted workspace
              <br />
              <b>PostgreSQL & FastAPI Authenticated</b>
            </span>
          </div>
        </div>

        <div className="auth-card">
          <div className="auth-tabs">
            <button
              className={isLogin ? "active" : ""}
              onClick={() => {
                setIsLogin(true);
                setError(null);
                setSuccessMessage(null);
              }}
              type="button"
            >
              Sign in
            </button>
            <button
              className={!isLogin ? "active" : ""}
              onClick={() => {
                setIsLogin(false);
                setError(null);
                setSuccessMessage(null);
              }}
              type="button"
            >
              Sign up
            </button>
          </div>

          <div className="auth-card-head">
            <span className="panel-kicker">
              {isLogin ? "RETURNING OPERATOR" : "NEW WORKSPACE"}
            </span>
            <h2>{isLogin ? "Access your workspace" : "Create your account"}</h2>
            <p>
              {isLogin
                ? "Use your registered credentials to sign in."
                : "Sign up to register your account in the PostgreSQL database."}
            </p>
          </div>

          <form onSubmit={submit}>
            {!isLogin && (
              <label>
                <span>Username</span>
                <div>
                  <UserRound size={14} />
                  <input
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="operator_name"
                  />
                </div>
              </label>
            )}

            <label>
              <span>{isLogin ? "Email or Username" : "Email address"}</span>
              <div>
                <Mail size={14} />
                <input
                  required
                  type={isLogin ? "text" : "email"}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isLogin ? "operator@company.com or username" : "operator@company.com"}
                />
              </div>
            </label>

            <label>
              <span>Password</span>
              <div>
                <LockKeyhole size={14} />
                <input
                  required
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
                <button
                  className="auth-eye"
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label="Show password"
                >
                  {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </label>

            {!isLogin && (
              <label>
                <span>Confirm Password</span>
                <div>
                  <LockKeyhole size={14} />
                  <input
                    required
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
              </label>
            )}

            {successMessage && (
              <div
                style={{
                  background: "#52c41a22",
                  border: "1px solid #52c41a66",
                  color: "#73d13d",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  fontSize: "12px",
                  marginTop: "4px",
                }}
              >
                {successMessage}
              </div>
            )}

            {error && (
              <div
                style={{
                  background: "#ff4d4f22",
                  border: "1px solid #ff4d4f66",
                  color: "#ff7875",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  fontSize: "12px",
                  marginTop: "4px",
                }}
              >
                {error}
              </div>
            )}

            <button className="auth-submit" type="submit" disabled={loading}>
              {loading
                ? "Processing..."
                : isLogin
                ? "Enter control center"
                : "Create workspace"}
              <ArrowRight size={16} />
            </button>
          </form>

          <div className="auth-note">
            First sign up to store your account in PostgreSQL DB, then sign in with your credentials.
          </div>
        </div>
      </section>

      <footer className="auth-footer">
        <span>RAZORRECOVER · OPERATOR EDITION · 2026</span>
        <span>SECURE / BOUNDED / EXPLAINABLE</span>
      </footer>
    </main>
  );
}
