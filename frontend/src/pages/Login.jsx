import { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useNavigate } from "react-router-dom";
import BackgroundVideo from "../components/BackgroundVideo";
import PasswordInput from "../components/PasswordInput";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { login } = useAuth();
  const nav = useNavigate();

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(username.trim(), password);
      nav("/");
    } catch (err) {
      const detail =
        err?.response?.data?.detail ||
        err?.response?.data?.non_field_errors?.[0];
      setError(detail || "Login failed. Check your username and password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <BackgroundVideo className="login-background-video" />
      <form className="card p-4 shadow-sm" onSubmit={submit}>
        <img className="login-logo" src="/maptech-logo.png" alt="Maptech Information Solutions Inc." />
        <h1 className="login-title">Welcome back</h1>
        <p className="login-subtitle">Sign in to your liquidation workspace.</p>
        {error && <div className="alert alert-danger">{error}</div>}
        <label className="form-label">Username</label>
        <input
          className="form-control mb-3"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <label className="form-label">Password</label>
        <PasswordInput
          wrapperClassName="mb-3"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button className="btn btn-success w-100" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
