import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { roleLabels } from "../pages/roleContent";

const nav = [
  ["Dashboard", "/", ["admin", "employee", "accounting_staff"], "dashboard"],
  ["Cash Advances", "/cash-advances", ["admin", "employee", "accounting_staff"], "wallet"],
  ["Liquidation Forms", "/liquidations", ["admin", "employee", "accounting_staff"], "form"],
  ["Supporting Documents", "/documents", ["admin", "employee", "accounting_staff"], "folder"],
  ["Reports", "/reports", ["admin", "accounting_staff"], "reports"],
  ["User Management", "/users", ["admin"], "users"],
];

const navIcons = {
  dashboard: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  employees: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
  wallet: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 9h18M16 14h2" /><path d="M6 5V4a1 1 0 0 1 1-1h12" /></>,
  form: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></>,
  folder: <><path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M3 10h18" /></>,
  reports: <><path d="M3 3v18h18" /><path d="m8 14 4-4 4 3 5-7" /></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 8v6M23 11h-6" /></>,
};

function SidebarIcon({ name }) {
  return (
    <svg className="sidebar-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {navIcons[name]}
    </svg>
  );
}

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
          <img className="brand-mark" src="/maptech-logo.png" alt="" aria-hidden="true" />
          <img className="brand-logo" src="/maptech-logo.png" alt="Maptech Information Solutions Inc." />
        </NavLink>

        <span className="sidebar-section-label">WORKSPACE</span>
        <nav aria-label="Main navigation">
          {nav.filter((item) => item[2].includes(user?.role)).map(([label, path, , icon]) => (
            <NavLink end={path === "/"} key={path} to={path} title={label} aria-label={label}>
              <SidebarIcon name={icon} />
              <span className="sidebar-nav-label">{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <NavLink className="sidebar-user" to="/profile" title="Profile & Settings" aria-label="Profile & Settings">
            <span className="user-avatar" aria-hidden="true">{initials(user?.full_name)}</span>
            <span className="sidebar-user-copy">
              <strong>{user?.full_name}</strong>
              <small>{role}</small>
            </span>
          </NavLink>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="topbar-heading">
            <small>MAPTECH · OPERATIONS</small>
            <strong>Liquidation Management System</strong>
          </div>
          <div className="topbar-actions">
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
