import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import api from "../api/client";
import {useAuth} from "../auth/AuthContext";
import {getRolePageContent} from "./roleContent";

const activeStatuses=["submitted","under_review","resubmitted","checked","awaiting_settlement","settled","for_audit","approved"];
const dashboardLinks={
 admin:{href:"/reports",label:"View Reports"},
 employee:{href:"/liquidations",label:"My Liquidations"},
 dept_head:{href:"/cash-advances",label:"Review Requests"},
 finance:{href:"/liquidations",label:"Open Finance Queue"},
 auditor:{href:"/liquidations",label:"Open Audit Queue"},
};

function statusLabel(status){
 return status.replaceAll("_"," ");
}

function getMetrics(role,items,advances){
 const count=(statuses)=>items.filter(item=>statuses.includes(item.status)).length;
 const pendingAdvances=advances.filter(item=>item.status==="pending").length;
 const metrics={
  admin:[["Liquidation Records",items.length],["Active Workflows",count(activeStatuses)],["Cash Advances",advances.length]],
  employee:[["My Liquidations",items.length],["Drafts / Returned",count(["draft","returned"])],["My Cash Advances",advances.length]],
  dept_head:[["Cash Advance Requests",advances.length],["Awaiting Review",pendingAdvances],["Liquidation Records",items.length]],
  finance:[["New Submissions",count(["submitted","resubmitted"])],["Under Review",count(["under_review"])],["Settlement / Audit",count(["checked","awaiting_settlement","settled","for_audit"]) ]],
  auditor:[["Awaiting Audit",count(["for_audit"])],["Returned",count(["returned"])],["Approved / Completed",count(["approved","completed"]) ]],
 };
 return metrics[role]||metrics.employee;
}

export default function Dashboard(){
 const {user}=useAuth();
 const [items,setItems]=useState([]);
 const [advances,setAdvances]=useState([]);
 const [error,setError]=useState("");
 const role=user?.role||"employee";
 const content=getRolePageContent("dashboard",role);
 const primaryLink=dashboardLinks[role]||dashboardLinks.employee;

 useEffect(()=>{
  Promise.all([api.get("/liquidations/"),api.get("/cash-advances/")])
   .then(([liquidations,cashAdvances])=>{
    setItems(liquidations.data.results||liquidations.data);
    setAdvances(cashAdvances.data.results||cashAdvances.data);
   })
   .catch(()=>setError("Unable to load dashboard information."));
 },[]);

 const metrics=getMetrics(role,items,advances);
 return <>
  <div className="page-heading">
   <div>
    <span className="eyebrow">OVERVIEW</span>
    <h1 className="page-title">{content.title}</h1>
    <p className="page-description">{content.description}</p>
   </div>
   <div className="d-flex flex-wrap gap-2">
    <Link className="btn btn-primary" to={primaryLink.href}>{primaryLink.label}</Link>
    {role==="finance"&&<Link className="btn btn-outline-secondary" to="/cash-advances">Cash Advances</Link>}
    {role==="admin"&&<Link className="btn btn-outline-secondary" to="/users">Manage Users</Link>}
   </div>
  </div>
  {error&&<div className="alert alert-warning" role="alert">{error}</div>}
  <div className="row g-3 dashboard-metrics">
   {metrics.map(([label,value],index)=><div className="col-sm-6 col-xl-4" key={label}>
    <div className={`metric-card metric-card-${index+1}`}>
     <span className="metric-label">{label}</span>
     <strong className="metric-value">{value}</strong>
     <span className="metric-marker" aria-hidden="true" />
    </div>
   </div>)}
  </div>
  <section className="section-card">
   <div className="section-heading">
    <div>
     <span className="eyebrow">LATEST ACTIVITY</span>
     <h2>{content.recentTitle}</h2>
     <p>Recent records available to your account.</p>
    </div>
    <Link className="btn btn-outline-secondary btn-sm" to={primaryLink.href}>
     {role==="employee"?"Open my liquidations":role==="dept_head"?"Review cash advances":"Open workspace"}
    </Link>
   </div>
   <div className="table-responsive">
    <table className="table app-table align-middle mb-0">
     <thead><tr><th>Reference</th><th>Employee</th><th>Date filed</th><th>Total expense</th><th>Status</th></tr></thead>
     <tbody>
      {items.slice(0,10).map(item=><tr key={item.id}>
       <td className="fw-semibold">{item.reference_no}</td>
       <td>{item.employee_name}</td>
       <td>{item.date_filed}</td>
       <td className="fw-semibold">₱{item.total_expense}</td>
       <td><span className={`status-chip status-${item.status}`}>{statusLabel(item.status)}</span></td>
      </tr>)}
      {!items.length&&<tr><td className="empty-table" colSpan="5">
       <strong>No liquidation records yet</strong>
       <span>Records will appear here as your account prepares or reviews liquidations.</span>
      </td></tr>}
     </tbody>
    </table>
   </div>
  </section>
 </>;
}
