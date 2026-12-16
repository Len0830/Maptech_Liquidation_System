import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useNavigate } from "react-router-dom";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { login } = useAuth();
  const nav = useNavigate();

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(username, password);
      nav("/");
    } catch {
      setError("Login failed. Check your username and password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="card p-4 shadow-sm" onSubmit={submit}>
        <h4>MAPTECH</h4>
        <p className="text-muted">Liquidation Management System</p>
        {error && <div className="alert alert-danger">{error}</div>}
        <label className="form-label">Username</label>
        <input
          className="form-control mb-3"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <label className="form-label">Password</label>
        <div className="password-field mb-3">
          <input
            className="form-control"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button
            type="button"
            className="password-toggle"
            onClick={() => setShowPassword((visible) => !visible)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            title={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 3l18 18M10.6 10.7a2 2 0 002.7 2.7M9.9 4.2A10.8 10.8 0 0112 4c5.5 0 9.5 5.5 9.5 8a9.5 9.5 0 01-2.1 3.2M6.2 6.2A10.7 10.7 0 002.5 12c0 2.5 4 8 9.5 8a9.8 9.8 0 003.8-.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M2.5 12c0-2.5 4-8 9.5-8s9.5 5.5 9.5 8-4 8-9.5 8-9.5-5.5-9.5-8z" fill="none" stroke="currentColor" strokeWidth="1.8"/>
                <circle cx="12" cy="12" r="2.8" fill="none" stroke="currentColor" strokeWidth="1.8"/>
              </svg>
            )}
          </button>
        </div>
        <button className="btn btn-success w-100" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
