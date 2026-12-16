import { useCallback, useEffect, useState } from "react";
import api from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { roleLabels } from "./roleContent";

const roles = ["admin", "employee", "dept_head", "finance", "auditor"];

function emptyForm() {
  return {
    username: "",
    password: "",
    first_name: "",
    last_name: "",
    email: "",
    employee_id: "",
    designation: "",
    department: "",
    role: "employee",
    is_active: true,
  };
}

function getErrorMessage(error) {
  const data = error.response?.data;
  if (!data) return "Request failed. Please try again.";
  if (typeof data === "string") return data;
  return Object.entries(data).map(([field, messages]) =>
    `${field}: ${Array.isArray(messages) ? messages.join(", ") : JSON.stringify(messages)}`
  ).join(" · ");
}

function getList(data) {
  return data.results || data;
}

export default function UserManagement() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [userResponse, departmentResponse] = await Promise.all([
      api.get("/auth/users/"),
      api.get("/departments/"),
    ]);
    setUsers(getList(userResponse.data));
    setDepartments(getList(departmentResponse.data));
  }, []);

  useEffect(() => {
    load().catch((requestError) => setError(getErrorMessage(requestError)));
  }, [load]);

  function editUser(account) {
    setEditingId(account.id);
    setForm({
      username: account.username,
      password: "",
      first_name: account.first_name || "",
      last_name: account.last_name || "",
      email: account.email || "",
      employee_id: account.employee_id || "",
      designation: account.designation || "",
      department: String(account.department || ""),
      role: account.role,
      is_active: account.is_active,
    });
    setError("");
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm());
    setError("");
    setNotice("");
  }

  async function saveUser(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    const payload = { ...form, department: Number(form.department) };
    if (!payload.password) delete payload.password;
    try {
      if (editingId) {
        await api.patch(`/auth/users/${editingId}/`, payload);
        setNotice("User account updated.");
      } else {
        await api.post("/auth/users/", payload);
        setNotice("User account created.");
      }
      setEditingId(null);
      setForm(emptyForm());
      await load();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mb-4">
        <h3>User Management</h3>
        <p className="text-muted mb-0">Create and manage application accounts, roles, and employee assignments.</p>
      </div>
      {error && <div className="alert alert-warning">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <form className="card p-4 mb-4" onSubmit={saveUser}>
        <h5>{editingId ? "Edit user account" : "Create user account"}</h5>
        <div className="row g-3">
          <div className="col-md-4">
            <label className="form-label">Username</label>
            <input className="form-control" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} maxLength="150" required />
          </div>
          <div className="col-md-4">
            <label className="form-label">First name</label>
            <input className="form-control" value={form.first_name} onChange={(event) => setForm({ ...form, first_name: event.target.value })} maxLength="150" required />
          </div>
          <div className="col-md-4">
            <label className="form-label">Last name</label>
            <input className="form-control" value={form.last_name} onChange={(event) => setForm({ ...form, last_name: event.target.value })} maxLength="150" />
          </div>
          <div className="col-md-4">
            <label className="form-label">Email</label>
            <input className="form-control" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} maxLength="254" />
          </div>
          <div className="col-md-4">
            <label className="form-label">Employee ID</label>
            <input className="form-control" value={form.employee_id} onChange={(event) => setForm({ ...form, employee_id: event.target.value })} maxLength="30" required />
          </div>
          <div className="col-md-4">
            <label className="form-label">Designation</label>
            <input className="form-control" value={form.designation} onChange={(event) => setForm({ ...form, designation: event.target.value })} maxLength="120" required />
          </div>
          <div className="col-md-4">
            <label className="form-label">Department</label>
            <select className="form-select" value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} required>
              <option value="">Choose department</option>
              {departments.map((department) => <option value={department.id} key={department.id}>{department.name}</option>)}
            </select>
          </div>
          <div className="col-md-4">
            <label className="form-label">Role</label>
            <select className="form-select" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })} disabled={editingId === currentUser?.id}>
              {roles.map((role) => <option value={role} key={role}>{roleLabels[role]}</option>)}
            </select>
            {editingId === currentUser?.id && <small className="text-muted">You cannot change your own administrator role.</small>}
          </div>
          <div className="col-md-4">
            <label className="form-label">{editingId ? "New password (optional)" : "Temporary password"}</label>
            <input className="form-control" type="password" autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required={!editingId} />
            {editingId && <small className="text-muted">Leave blank to keep the current password.</small>}
          </div>
          <div className="col-12">
            <label className="form-check-label">
              <input className="form-check-input me-2" type="checkbox" checked={form.is_active} disabled={editingId === currentUser?.id} onChange={(event) => setForm({ ...form, is_active: event.target.checked })} />
              Account active
            </label>
            {editingId === currentUser?.id && <small className="text-muted d-block">You cannot deactivate your own account.</small>}
          </div>
          <div className="col-12 d-flex gap-2">
            <button className="btn btn-success" type="submit" disabled={busy}>{busy ? "Saving…" : editingId ? "Save changes" : "Create account"}</button>
            {editingId && <button className="btn btn-outline-secondary" type="button" onClick={cancelEdit}>Cancel</button>}
          </div>
        </div>
      </form>

      <div className="card p-3">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h5 className="mb-0">Application accounts</h5>
          <span className="text-muted small">{users.length} account(s)</span>
        </div>
        <div className="table-responsive">
          <table className="table table-striped align-middle mb-0">
            <thead>
              <tr><th>Name</th><th>Username</th><th>Role</th><th>Department</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              {users.map((account) => (
                <tr key={account.id}>
                  <td>{[account.first_name, account.last_name].filter(Boolean).join(" ") || account.username}</td>
                  <td>{account.username}</td>
                  <td>{roleLabels[account.role] || account.role}</td>
                  <td>{account.department_name}</td>
                  <td><span className={`badge ${account.is_active ? "text-bg-success" : "text-bg-secondary"}`}>{account.is_active ? "Active" : "Inactive"}</span></td>
                  <td><button className="btn btn-sm btn-outline-secondary" type="button" onClick={() => editUser(account)}>Edit</button></td>
                </tr>
              ))}
              {!users.length && <tr><td className="text-muted py-3" colSpan="6">No user accounts found.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
