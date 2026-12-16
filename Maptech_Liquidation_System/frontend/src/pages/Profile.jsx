import { useState } from "react";
import api from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { roleLabels } from "./roleContent";

const emptyPassword = { old_password: "", new_password: "", confirm_password: "" };

function getErrorMessage(error) {
  const data = error.response?.data;
  if (!data) return "Request failed. Please try again.";
  if (typeof data === "string") return data;
  return Object.entries(data).map(([field, messages]) =>
    `${field}: ${Array.isArray(messages) ? messages.join(", ") : JSON.stringify(messages)}`
  ).join(" · ");
}

export default function Profile() {
  const { user, refreshUser } = useAuth();
  const [profile, setProfile] = useState({
    first_name: user?.first_name || "",
    last_name: user?.last_name || "",
    email: user?.email || "",
  });
  const [password, setPassword] = useState(emptyPassword);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function saveProfile(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await api.patch("/auth/me/", profile);
      await refreshUser();
      setNotice("Profile updated.");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setError("");
    setNotice("");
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
      setPassword(emptyPassword);
      setNotice("Password updated.");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="account-settings">
      <div className="mb-4">
        <h3>Profile &amp; Account Settings</h3>
        <p className="text-muted mb-0">Manage your personal information and sign-in password.</p>
      </div>
      {error && <div className="alert alert-warning">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="row g-4">
        <div className="col-lg-7">
          <form className="card p-4 h-100" onSubmit={saveProfile}>
            <h5>Profile information</h5>
            <p className="text-muted small">Your username, role, and employee assignment are managed by an administrator.</p>
            <div className="row g-3">
              <div className="col-sm-6">
                <label className="form-label">First name</label>
                <input className="form-control" value={profile.first_name} onChange={(event) => setProfile({ ...profile, first_name: event.target.value })} maxLength="150" required />
              </div>
              <div className="col-sm-6">
                <label className="form-label">Last name</label>
                <input className="form-control" value={profile.last_name} onChange={(event) => setProfile({ ...profile, last_name: event.target.value })} maxLength="150" />
              </div>
              <div className="col-12">
                <label className="form-label">Email</label>
                <input className="form-control" type="email" value={profile.email} onChange={(event) => setProfile({ ...profile, email: event.target.value })} maxLength="254" />
              </div>
              <div className="col-sm-6">
                <label className="form-label">Username</label>
                <input className="form-control" value={user?.username || ""} readOnly />
              </div>
              <div className="col-sm-6">
                <label className="form-label">Role</label>
                <input className="form-control" value={roleLabels[user?.role] || user?.role || ""} readOnly />
              </div>
              <div className="col-sm-6">
                <label className="form-label">Designation</label>
                <input className="form-control" value={user?.designation || ""} readOnly />
              </div>
              <div className="col-sm-6">
                <label className="form-label">Department</label>
                <input className="form-control" value={user?.department || ""} readOnly />
              </div>
              <div className="col-12">
                <button className="btn btn-success" type="submit" disabled={busy}>Save profile</button>
              </div>
            </div>
          </form>
        </div>

        <div className="col-lg-5">
          <form className="card p-4 h-100" onSubmit={changePassword}>
            <h5>Change password</h5>
            <p className="text-muted small">Choose a strong password that you do not use elsewhere.</p>
            <div className="mb-3">
              <label className="form-label">Current password</label>
              <input className="form-control" type="password" autoComplete="current-password" value={password.old_password} onChange={(event) => setPassword({ ...password, old_password: event.target.value })} required />
            </div>
            <div className="mb-3">
              <label className="form-label">New password</label>
              <input className="form-control" type="password" autoComplete="new-password" value={password.new_password} onChange={(event) => setPassword({ ...password, new_password: event.target.value })} required />
            </div>
            <div className="mb-3">
              <label className="form-label">Confirm new password</label>
              <input className="form-control" type="password" autoComplete="new-password" value={password.confirm_password} onChange={(event) => setPassword({ ...password, confirm_password: event.target.value })} required />
            </div>
            <button className="btn btn-outline-success align-self-start" type="submit" disabled={busy}>Update password</button>
          </form>
        </div>
      </div>
    </div>
  );
}
