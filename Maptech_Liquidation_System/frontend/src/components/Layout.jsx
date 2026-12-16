import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { roleLabels } from "../pages/roleContent";

const nav = [
  ["Dashboard", "/", ["admin", "employee", "dept_head", "finance", "auditor"]],
  ["Employees", "/employees", ["admin", "dept_head", "finance", "auditor"]],
  ["Cash Advances", "/cash-advances", ["admin", "employee", "dept_head", "finance", "auditor"]],
  ["Liquidation Forms", "/liquidations", ["admin", "employee", "dept_head", "finance", "auditor"]],
  ["Supporting Documents", "/documents", ["admin", "employee", "dept_head", "finance", "auditor"]],
  ["Reports", "/reports", ["admin", "employee", "dept_head", "finance", "auditor"]],
  ["Profile & Settings", "/profile", ["admin", "employee", "dept_head", "finance", "auditor"]],
  ["User Management", "/users", ["admin"]],
];

function initials(name) {
  return (name || "User")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const role = roleLabels[user?.role] || user?.role;

  async function doLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <NavLink className="sidebar-brand" to="/" aria-label="Maptech dashboard">
          <span className="brand-mark" aria-hidden="true">M</span>
          <span className="brand-copy">
            <strong>MAPTECH</strong>
            <small>Liquidation Management</small>
          </span>
        </NavLink>

        <span className="sidebar-section-label">WORKSPACE</span>
        <nav aria-label="Main navigation">
          {nav.filter((item) => item[2].includes(user?.role)).map(([label, path]) => (
            <NavLink end={path === "/"} key={path} to={path}>
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="sidebar-section-label">SIGNED IN AS</span>
          <div className="sidebar-user">
            <span className="user-avatar" aria-hidden="true">{initials(user?.full_name)}</span>
            <span className="sidebar-user-copy">
              <strong>{user?.full_name}</strong>
              <small>{role}</small>
            </span>
          </div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="topbar-heading">
            <small>MAPTECH · OPERATIONS</small>
            <strong>Liquidation Management System</strong>
          </div>
          <div className="topbar-actions">
            <NavLink className="topbar-profile" to="/profile">
              <span className="user-avatar" aria-hidden="true">{initials(user?.full_name)}</span>
              <span className="topbar-user-copy">
                <strong>{user?.full_name}</strong>
                <small>{role}</small>
              </span>
            </NavLink>
            <button className="btn btn-outline-secondary btn-sm" onClick={doLogout}>Log out</button>
          </div>
        </header>
        <main>
          <div className="route-transition" key={location.pathname}>
            <Outlet />
          </div>
        </main>
      </section>
    </div>
  );
}
