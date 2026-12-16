import {BrowserRouter,Routes,Route,Navigate} from "react-router-dom";
import {AuthProvider,useAuth} from "./auth/AuthContext";
import Layout from "./components/Layout";import Login from "./pages/Login";import Dashboard from "./pages/Dashboard";import Liquidations from "./pages/Liquidations";import Placeholder from "./pages/Placeholder";
import Reports from "./pages/Reports";
import Profile from "./pages/Profile";
import UserManagement from "./pages/UserManagement";
function Guard({children}){const {user,loading}=useAuth();if(loading)return <div className="p-5">Loading…</div>;return user?children:<Navigate to="/login" replace/>;}
function AppRoutes(){const {user}=useAuth();return <Routes><Route path="/login" element={user?<Navigate to="/"/>:<Login/>}/><Route element={<Guard><Layout/></Guard>}><Route path="/" element={<Dashboard/>}/><Route path="/liquidations" element={<Liquidations/>}/><Route path="/employees" element={<Placeholder page="employees"/>}/><Route path="/cash-advances" element={<Placeholder page="cashAdvances"/>}/><Route path="/documents" element={<Placeholder page="documents"/>}/><Route path="/reports" element={<Reports/>}/><Route path="/profile" element={<Profile/>}/><Route path="/users" element={user?.role==="admin"?<UserManagement/>:<Navigate to="/" replace/>}/></Route><Route path="*" element={<Navigate to="/"/>}/></Routes>}
export default function App(){return <BrowserRouter><AuthProvider><AppRoutes/></AuthProvider></BrowserRouter>}
