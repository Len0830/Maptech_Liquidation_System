import { useEffect, useState } from "react";
import api from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { getRolePageContent } from "./roleContent";

const statuses = [
  "draft",
  "submitted",
  "under_review",
  "returned",
  "resubmitted",
  "checked",
  "awaiting_settlement",
  "settled",
  "for_audit",
  "approved",
  "rejected",
  "completed",
];

function readResults(data) {
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.results) ? data.results : [];
}

function statusLabel(status) {
  return status.replaceAll("_", " ");
}

function currency(value) {
  return `₱${Number(value || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function Reports() {
  const { user } = useAuth();
  const content = getRolePageContent("reports", user?.role);
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const presentStatuses = statuses.filter((status) =>
    items.some((item) => item.status === status)
  );
  useEffect(() => {
    let active = true;
    api.get("/liquidations/")
      .then((response) => {
        if (active) setItems(readResults(response.data));
      })
      .catch(() => {
        if (active) setError("Could not load report data. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const total = (field) => items.reduce((sum, item) => sum + Number(item[field] || 0), 0);

  return <>
    <div className="page-heading">
      <div>
        <span className="eyebrow">ROLE-SCOPED ANALYTICS</span>
        <h1 className="page-title">{content.title}</h1>
        <p className="page-description">{content.description}</p>
      </div>
      <button type="button" className="btn btn-outline-secondary no-print" onClick={() => window.print()}>
        Print report
      </button>
    </div>

    {error && <div className="alert alert-warning no-print" role="alert">{error}</div>}

    <div className="row g-3 dashboard-metrics">
      <div className="col-sm-6 col-xl-4"><div className="metric-card metric-card-1">
        <span className="metric-label">Liquidations in report</span><strong className="metric-value">{items.length}</strong><span className="metric-marker" aria-hidden="true"/>
      </div></div>
      <div className="col-sm-6 col-xl-4"><div className="metric-card metric-card-2">
        <span className="metric-label">Total expenses</span><strong className="metric-value metric-value-currency">{currency(total("total_expense"))}</strong><span className="metric-marker" aria-hidden="true"/>
      </div></div>
      <div className="col-sm-6 col-xl-4"><div className="metric-card metric-card-3">
        <span className="metric-label">Returned / reimbursed</span><strong className="metric-value metric-value-currency">{currency(total("amount_returned") + total("amount_to_be_reimbursed"))}</strong><span className="metric-marker" aria-hidden="true"/>
      </div></div>
    </div>

    <section className="section-card workspace-report-section">
      <div className="section-heading">
        <div><span className="eyebrow">WORKFLOW BREAKDOWN</span><h2>Status Summary</h2><p>Counts and expense totals by workflow status.</p></div>
      </div>
      {loading ? <div className="workspace-loading" role="status">Loading report data…</div> : <div className="table-responsive">
        <table className="table app-table align-middle mb-0">
          <thead><tr><th>Status</th><th>Records</th><th>Total expenses</th></tr></thead>
          <tbody>{presentStatuses.map((status) => {
            const matching = items.filter((item) => item.status === status);
            const amount = matching.reduce((sum, item) => sum + Number(item.total_expense || 0), 0);
            return <tr key={status}>
              <td><span className={`status-chip status-${status}`}>{statusLabel(status)}</span></td>
              <td>{matching.length}</td><td className="fw-semibold">{currency(amount)}</td>
            </tr>;
          })}
            {!presentStatuses.length && <tr><td className="empty-table" colSpan="3">
              <strong>No liquidation statuses to report</strong>
              <span>Statuses will appear here when matching records are available.</span>
            </td></tr>}
          </tbody>
        </table>
      </div>}
    </section>

    <section className="section-card workspace-report-section">
      <div className="section-heading">
        <div><span className="eyebrow">RECORD DETAIL</span><h2>Liquidation Records</h2><p>Records available to your signed-in role.</p></div>
      </div>
      {loading ? <div className="workspace-loading" role="status">Loading liquidation records…</div> : <div className="table-responsive">
        <table className="table app-table align-middle mb-0">
          <thead><tr><th>Reference</th><th>Employee</th><th>Filed</th><th>Total expense</th><th>Returned</th><th>Reimbursed</th><th>Status</th></tr></thead>
          <tbody>
            {items.map((item) => <tr key={item.id}>
              <td className="fw-semibold">{item.reference_no}</td><td>{item.employee_name}</td><td>{item.date_filed}</td>
              <td>{currency(item.total_expense)}</td><td>{currency(item.amount_returned)}</td>
              <td>{currency(item.amount_to_be_reimbursed)}</td><td><span className={`status-chip status-${item.status}`}>{statusLabel(item.status)}</span></td>
            </tr>)}
            {!items.length && <tr><td className="empty-table" colSpan="7">
              <strong>No liquidation records in this report</strong><span>Records will appear here when available to your role.</span>
            </td></tr>}
          </tbody>
        </table>
      </div>}
    </section>
  </>;
}
