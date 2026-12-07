import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/client";
import { useAuth } from "../auth/AuthContext";
import BackgroundVideo from "../components/BackgroundVideo";
import PasswordInput from "../components/PasswordInput";

function getErrorMessage(error) {
  const data = error.response?.data;
  if (!data) return "Request failed. Please try again.";
  if (typeof data === "string") return data;
  return Object.entries(data).map(([field, messages]) =>
    `${field}: ${Array.isArray(messages) ? messages.join(", ") : JSON.stringify(messages)}`
  ).join(" · ");
}

export default function TemporaryPasswordChange() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState({
    old_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (password.new_password !== password.confirm_password) {
      setError("New password and confirmation do not match.");
      return;
    }

    setBusy(true);
    try {
      await api.post("/auth/change-password/", {
        old_password: password.old_password,
        new_password: password.new_password,
      });
      await refreshUser();
      navigate("/", { replace: true });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="login-wrap">
      <BackgroundVideo className="login-background-video" />
      <form className="card p-4 shadow-sm" onSubmit={submit}>
        <img className="login-logo" src="/maptech-logo.png" alt="Maptech Information Solutions Inc." />
        <h1 className="login-title">Set a new password</h1>
        <p className="login-subtitle">
          Welcome{user?.first_name ? `, ${user.first_name}` : ""}. Change your temporary password to continue.
        </p>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        <label className="form-label" htmlFor="temporary-password">Temporary password</label>
        <PasswordInput
          id="temporary-password"
          wrapperClassName="mb-3"
          autoComplete="current-password"
          value={password.old_password}
          onChange={(event) => setPassword({ ...password, old_password: event.target.value })}
          required
        />
        <label className="form-label" htmlFor="new-password">New password</label>
        <PasswordInput
          id="new-password"
          wrapperClassName="mb-3"
          autoComplete="new-password"
          value={password.new_password}
          onChange={(event) => setPassword({ ...password, new_password: event.target.value })}
          minLength={8}
          required
        />
        <label className="form-label" htmlFor="confirm-password">Confirm new password</label>
        <PasswordInput
          id="confirm-password"
          wrapperClassName="mb-3"
          autoComplete="new-password"
          value={password.confirm_password}
          onChange={(event) => setPassword({ ...password, confirm_password: event.target.value })}
          minLength={8}
          required
        />
        <button className="btn btn-success w-100" type="submit" disabled={busy}>
          {busy ? "Updating password…" : "Update password"}
        </button>
        <button className="btn btn-link mt-2" type="button" onClick={signOut}>
          Log out
        </button>
      </form>
    </div>
  );
}
