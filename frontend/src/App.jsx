import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Liquidations from "./pages/Liquidations";
import Placeholder from "./pages/Placeholder";
import Reports from "./pages/Reports";
import Profile from "./pages/Profile";
import UserManagement from "./pages/UserManagement";
import TemporaryPasswordChange from "./pages/TemporaryPasswordChange";

function Guard({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-5">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return user.must_change_password ? <Navigate to="/change-password" replace /> : children;
}

function RoleGuard({ roles, children }) {
  const { user } = useAuth();
  return roles.includes(user?.role) ? children : <Navigate to="/" replace />;
}

function AppRoutes() {
  const { user, loading } = useAuth();
  return (
    <Routes>
      <Route
        path="/login"
        element={loading ? <div className="p-5">Loading…</div> : user ? <Navigate to="/" replace /> : <Login />}
      />
      <Route
        path="/change-password"
        element={
          loading ? <div className="p-5">Loading…</div> :
          user?.must_change_password ? <TemporaryPasswordChange /> :
          user ? <Navigate to="/" replace /> : <Navigate to="/login" replace />
        }
      />
      <Route element={<Guard><Layout /></Guard>}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/liquidations" element={<Liquidations />} />
        <Route path="/cash-advances" element={<Placeholder page="cashAdvances" />} />
        <Route path="/documents" element={<Placeholder page="documents" />} />
        <Route path="/reports" element={<RoleGuard roles={["admin", "accounting_staff"]}><Reports /></RoleGuard>} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/users" element={<RoleGuard roles={["admin"]}><UserManagement /></RoleGuard>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return <BrowserRouter><AuthProvider><AppRoutes /></AuthProvider></BrowserRouter>;
}
