import { useCallback, useEffect, useState } from "react";
import api from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { roleLabels } from "./roleContent";
import PasswordInput from "../components/PasswordInput";

const roles = ["admin", "employee", "accounting_staff"];
const TEMPORARY_PASSWORD = "MAP2022";

function emptyForm() {
  return {
    username: "",
    password: TEMPORARY_PASSWORD,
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
  const [statusFilter, setStatusFilter] = useState("all");
  const [createdTemporaryPassword, setCreatedTemporaryPassword] = useState("");

  const load = useCallback(async () => {
    const [userResponse, departmentResponse] = await Promise.all([
      api.get("/auth/users/"),
      api.get("/departments/"),
    ]);
    setUsers(getList(userResponse.data));
    setDepartments(getList(departmentResponse.data));
  }, []);
  const filteredUsers = users.filter((account) =>
    statusFilter === "all" || account.is_active === (statusFilter === "active")
  );

  useEffect(() => {
    load().catch((requestError) => setError(getErrorMessage(requestError)));
  }, [load]);

  function editUser(account) {
    setCreatedTemporaryPassword("");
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
    setCreatedTemporaryPassword("");
    setEditingId(null);
    setForm(emptyForm());
    setError("");
    setNotice("");
  }

  async function saveUser(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setCreatedTemporaryPassword("");
    setBusy(true);
    const isCreating = !editingId;
    const submittedPassword = isCreating ? TEMPORARY_PASSWORD : "";
    const payload = {
      ...form,
      ...(isCreating ? { password: TEMPORARY_PASSWORD } : {}),
      department: Number(form.department),
    };
    if (!payload.password) delete payload.password;
    try {
      if (editingId) {
        await api.patch(`/auth/users/${editingId}/`, payload);
        setNotice("User account updated.");
      } else {
        await api.post("/auth/users/", payload);
        setNotice("User account created. The user must change this temporary password at first sign-in.");
        setCreatedTemporaryPassword(submittedPassword);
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
      {notice && <div className="alert alert-success">
        <div>{notice}</div>
        {createdTemporaryPassword && <div className="mt-2">
          Temporary password: <code className="user-temporary-password">{createdTemporaryPassword}</code>
        </div>}
      </div>}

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
            {editingId ? (
              <PasswordInput autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required={false} />
            ) : (
              <input className="form-control" type="text" autoComplete="new-password" value={form.password} readOnly required />
            )}
            {!editingId && <small className="text-muted">All new accounts use MAP2022 and must change it at first sign-in.</small>}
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
        <div className="account-list-toolbar mb-3">
          <h5 className="mb-0">Application accounts</h5>
          <div className="account-list-controls">
            <label className="account-status-filter-label" htmlFor="account-status-filter">Status Filter</label>
            <select
              className="form-select form-select-sm"
              id="account-status-filter"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <span className="text-muted small">
              {filteredUsers.length} of {users.length} account{users.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>
        <div className="table-responsive">
          <table className="table table-striped align-middle mb-0">
            <thead>
              <tr><th>Name</th><th>Username</th><th>Role</th><th>Department</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              {filteredUsers.map((account) => (
                <tr key={account.id}>
                  <td>{[account.first_name, account.last_name].filter(Boolean).join(" ") || account.username}</td>
                  <td>{account.username}</td>
                  <td>{roleLabels[account.role] || account.role}</td>
                  <td>{account.department_name}</td>
                  <td><span className={`badge ${account.is_active ? "text-bg-success" : "text-bg-secondary"}`}>{account.is_active ? "Active" : "Inactive"}</span></td>
                  <td><button className="btn btn-sm btn-outline-secondary" type="button" onClick={() => editUser(account)}>Edit</button></td>
                </tr>
              ))}
              {!filteredUsers.length && <tr><td className="text-muted py-3" colSpan="6">
                {users.length ? `No ${statusFilter} accounts found.` : "No user accounts found."}
              </td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
