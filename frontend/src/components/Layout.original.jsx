import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

const A = ["admin"], ALL = ["admin", "employee", "dept_head", "finance", "auditor"];
// ready: false = module not built yet (shown disabled). Roles follow the spec's permission lists.
export const NAV = [
  { label: "Dashboard", to: "/", roles: ALL, ready: true },
  { label: "Employees", to: "/employees", roles: A },
  { label: "Cash Advances", to: "/cash-advances", roles: ["admin", "employee", "dept_head", "finance"] },
  { label: "Liquidation Forms", to: "/liquidations", roles: ALL, ready: true },
  { label: "Supporting Documents", to: "/documents", roles: ["admin", "employee", "finance", "auditor"] },
  { label: "Approvals", to: "/approvals", roles: ["dept_head", "finance", "auditor"] },
  { label: "Import / Export", to: "/import-export", roles: ["admin", "finance"] },
  { label: "Reports", to: "/reports", roles: ["admin", "dept_head", "finance", "auditor"] },
  { label: "Audit Logs", to: "/audit-logs", roles: ["admin", "auditor"] },
  { label: "Settings", to: "/settings", roles: A },
];
const ROLE_LABEL = { admin: "Administrator", employee: "Employee", dept_head: "Department Head",
                     finance: "Finance / Accounting", auditor: "Auditor" };

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const doLogout = async () => { await logout(); navigate("/login"); };

  return (
    <div className="d-flex">
      <aside className="sidebar p-3">
        <h6 className="fw-bold mb-1">MAPTECH</h6>
        <div className="small mb-4 opacity-75">Liquidation Management</div>
        <nav className="nav flex-column gap-1">
          {NAV.filter((n) => n.roles.includes(user.role)).map((n) =>
            n.ready ? (
              <NavLink key={n.to} to={n.to} end={n.to === "/"} className="nav-link">{n.label}</NavLink>
            ) : (
              <span key={n.to} className="nav-link disabled" title="Coming in a later module">{n.label}</span>
            )
          )}
        </nav>
      </aside>
      <div className="flex-grow-1">
        <header className="topbar d-flex justify-content-between align-items-center px-4 py-2">
          <strong>Liquidation Management System</strong>
          <div className="dropdown">
            <button className="btn btn-sm btn-outline-success dropdown-toggle" data-bs-toggle="dropdown">
              {user.full_name} · {ROLE_LABEL[user.role]}
            </button>
            <ul className="dropdown-menu dropdown-menu-end">
              <li className="dropdown-item-text small text-muted">{user.designation} — {user.department}</li>
              <li><hr className="dropdown-divider" /></li>
              <li><button className="dropdown-item" onClick={doLogout}>Log out</button></li>
            </ul>
          </div>
        </header>
        <main className="p-4"><Outlet /></main>
      </div>
    </div>
  );
}
