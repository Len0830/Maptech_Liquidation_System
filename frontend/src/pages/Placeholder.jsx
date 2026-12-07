import { useEffect, useState } from "react";
import api from "../api/client";
import { useAuth } from "../auth/AuthContext";
import ActionConfirmDialog from "../components/ActionConfirmDialog";
import { getRolePageContent, roleLabels } from "./roleContent";

const pageConfig = {
  cashAdvances: { endpoint: "/cash-advances/", label: "cash advance records" },
  documents: { endpoint: "/documents/", label: "supporting documents" },
};

const documentTypeLabels = {
  itinerary: "Itinerary Form",
  receipt: "Receipt",
  soa: "Statement of Account",
  sales_invoice: "Sales Invoice",
  minutes: "Minutes of Meeting",
  service_report: "Service Report",
  ocular: "Ocular Inspection Report",
  pc_request: "Petty Cash Request",
  pc_voucher: "Petty Cash Voucher",
  ca_request: "Cash Advance Request",
  payment_request: "Payment Request",
};

const cashAdvanceStatusLabels = {
  pending: "Pending Accounting Review",
  approved: "Approved",
  rejected: "Rejected",
  disbursed: "Disbursed",
};

const searchFields = {
  cashAdvances: ["reference_no", "employee_name", "cost_center", "project_client", "purpose", "status", "review_remarks"],
  documents: ["original_name", "doc_type", "liquidation_reference", "employee_name"],
};

function readResults(data) {
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.results) ? data.results : [];
}

function errorMessage(error) {
  const data = error.response?.data;
  if (!data) return "The request failed. Please try again.";
  if (typeof data === "string") return data;
  if (typeof data.detail === "string") return data.detail;
  return Object.entries(data)
    .map(([field, messages]) => `${field}: ${Array.isArray(messages) ? messages.join(", ") : String(messages)}`)
    .join(" · ");
}

function formatCurrency(value) {
  const amount = Number(value || 0);
  return `₱${(Number.isFinite(amount) ? amount : 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatBytes(bytes) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function localDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function newAdvanceRequest() {
  return {
    cost_center: "",
    project_client: "",
    request_date: localDate(),
    purpose: "",
    requested_amount: "",
  };
}

function getSummary(page, items, role) {
  if (page === "cashAdvances") {
    const pending = items.filter((item) => item.status === "pending").length;
    const approved = items.filter((item) => item.status === "approved").length;
    const requested = items.reduce((total, item) => total + Number(item.requested_amount || 0), 0);
    return [
      ["Requests", items.length],
      [role === "accounting_staff" ? "Ready to disburse" : "Awaiting review", role === "accounting_staff" ? approved : pending],
      ["Requested amount", formatCurrency(requested)],
    ];
  }
  return [
    ["Documents", items.length],
    ["Receipts", items.filter((item) => item.doc_type === "receipt").length],
    ["Linked records", new Set(items.map((item) => item.liquidation)).size],
  ];
}

export default function Placeholder({ page = "cashAdvances" }) {
  const { user } = useAuth();
  const content = getRolePageContent(page, user?.role);
  const config = pageConfig[page];
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [request, setRequest] = useState(newAdvanceRequest);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [advanceBusy, setAdvanceBusy] = useState("");
  const [pendingAdvanceAction, setPendingAdvanceAction] = useState(null);
  const [advanceRemarks, setAdvanceRemarks] = useState("");
  const [advanceActionError, setAdvanceActionError] = useState("");
  const [disbursementTarget, setDisbursementTarget] = useState(null);
  const [disbursementForm, setDisbursementForm] = useState({ date: localDate(), amount: "" });
  const [disbursementSaving, setDisbursementSaving] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadRecords() {
      setLoading(true);
      setError("");
      try {
        if (page === "documents") {
          const [documentsResponse, liquidationsResponse] = await Promise.all([
            api.get(config.endpoint),
            api.get("/liquidations/"),
          ]);
          if (!active) return;
          const liquidations = readResults(liquidationsResponse.data);
          const liquidationById = new Map(liquidations.map((item) => [item.id, item]));
          setItems(readResults(documentsResponse.data).map((document) => {
            const liquidation = liquidationById.get(document.liquidation);
            return {
              ...document,
              liquidation_reference: liquidation?.reference_no || `Record #${document.liquidation}`,
              employee_name: liquidation?.employee_name || "",
            };
          }));
        } else {
          const response = await api.get(config.endpoint);
          if (active) setItems(readResults(response.data));
        }
      } catch (requestError) {
        if (active) setError(`Unable to load ${config.label}. ${errorMessage(requestError)}`);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadRecords();
    return () => {
      active = false;
    };
  }, [config.endpoint, config.label, page, refreshKey]);

  async function submitAdvanceRequest(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api.post("/cash-advances/", request);
      setRequest(newAdvanceRequest());
      setNotice("Your cash advance request has been submitted.");
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setError(`Could not submit the request. ${errorMessage(requestError)}`);
    } finally {
      setSaving(false);
    }
  }

  function openCashAdvanceDialog(advance, action) {
    setPendingAdvanceAction({ advance, action });
    setAdvanceRemarks("");
    setAdvanceActionError("");
    setError("");
    setNotice("");
  }

  async function reviewCashAdvance(event) {
    event.preventDefault();
    if (!pendingAdvanceAction) return;
    const { advance, action } = pendingAdvanceAction;
    const remarks = advanceRemarks.trim();
    if (action === "reject" && !remarks) {
      setAdvanceActionError("A rejection reason is required.");
      return;
    }
    const payload = action === "reject" ? { remarks } : {};
    setAdvanceBusy(`${advance.id}-${action}`);
    setAdvanceActionError("");
    setError("");
    setNotice("");
    try {
      await api.post(`/cash-advances/${advance.id}/${action}/`, payload);
      setNotice(`${advance.reference_no} ${action === "approve" ? "approved" : "rejected"}.`);
      setPendingAdvanceAction(null);
      setAdvanceRemarks("");
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      const message = `Could not ${action} this request. ${errorMessage(requestError)}`;
      setError(message);
      setAdvanceActionError(message);
    } finally {
      setAdvanceBusy("");
    }
  }

  function beginDisbursement(advance) {
    setDisbursementTarget(advance);
    setDisbursementForm({ date: localDate(), amount: advance.requested_amount || "" });
    setError("");
    setNotice("");
  }

  async function submitDisbursement(event) {
    event.preventDefault();
    setDisbursementSaving(true);
    setError("");
    setNotice("");
    try {
      await api.post(`/cash-advances/${disbursementTarget.id}/disburse/`, {
        disbursement_date: disbursementForm.date,
        disbursed_amount: disbursementForm.amount,
      });
      setNotice(`${disbursementTarget.reference_no} marked as disbursed.`);
      setDisbursementTarget(null);
      setRefreshKey((current) => current + 1);
    } catch (requestError) {
      setError(`Could not record the disbursement. ${errorMessage(requestError)}`);
    } finally {
      setDisbursementSaving(false);
    }
  }

  const normalizedSearch = search.trim().toLowerCase();
  const filteredItems = items.filter((item) =>
    searchFields[page].some((field) => String(item[field] ?? "").toLowerCase().includes(normalizedSearch))
  );
  const documentFolders = Array.from(filteredItems.reduce((folders, document) => {
    const folderKey = String(document.liquidation);
    const folder = folders.get(folderKey) || {
      id: document.liquidation,
      reference: document.liquidation_reference,
      employee: document.employee_name,
      documents: [],
    };
    folder.documents.push(document);
    folders.set(folderKey, folder);
    return folders;
  }, new Map()).values());
  const summary = getSummary(page, items, user?.role);
  const canRequestAdvance = page === "cashAdvances" && user?.role === "employee";
  const fileBase = new URL(api.defaults.baseURL, window.location.origin).origin;

  return <>
    <div className="page-heading">
      <div>
        <span className="eyebrow">{roleLabels[user?.role] || "ACCOUNT"} WORKSPACE</span>
        <h1 className="page-title">{content.title}</h1>
        <p className="page-description">{content.description}</p>
      </div>
    </div>

    {error && <div className="alert alert-warning" role="alert">{error}</div>}
    {notice && <div className="alert alert-success" role="status">{notice}</div>}

    <div className="row g-3 workspace-stats">
      {summary.map(([label, value], index) => <div className="col-sm-6 col-xl-4" key={label}>
        <div className={`metric-card metric-card-${index + 1}`}>
          <span className="metric-label">{label}</span>
          <strong className="metric-value">{value}</strong>
          <span className="metric-marker" aria-hidden="true" />
        </div>
      </div>)}
    </div>

    {canRequestAdvance && <section className="section-card workspace-request-card">
      <div className="section-heading">
        <div>
          <span className="eyebrow">NEW REQUEST</span>
          <h2>Request a Cash Advance</h2>
          <p>Submit a request linked to your employee account.</p>
        </div>
      </div>
      <form className="workspace-form" onSubmit={submitAdvanceRequest}>
        <div className="row g-3">
          <div className="col-md-6">
            <label className="form-label" htmlFor="advance-cost-center">Cost center</label>
            <input id="advance-cost-center" className="form-control" value={request.cost_center} required
              onChange={(event) => setRequest({ ...request, cost_center: event.target.value })}/>
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="advance-project">Project / client</label>
            <input id="advance-project" className="form-control" value={request.project_client}
              onChange={(event) => setRequest({ ...request, project_client: event.target.value })}/>
          </div>
          <div className="col-md-4">
            <label className="form-label" htmlFor="advance-date">Request date</label>
            <input id="advance-date" className="form-control" type="date" value={request.request_date} required
              onChange={(event) => setRequest({ ...request, request_date: event.target.value })}/>
          </div>
          <div className="col-md-4">
            <label className="form-label" htmlFor="advance-amount">Requested amount (₱)</label>
            <input id="advance-amount" className="form-control" type="number" min="0.01" step="0.01"
              value={request.requested_amount} required
              onChange={(event) => setRequest({ ...request, requested_amount: event.target.value })}/>
          </div>
          <div className="col-12">
            <label className="form-label" htmlFor="advance-purpose">Purpose</label>
            <textarea id="advance-purpose" className="form-control" rows="3" value={request.purpose} required
              onChange={(event) => setRequest({ ...request, purpose: event.target.value })}/>
          </div>
          <div className="col-12">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Submitting…" : "Submit request"}
            </button>
          </div>
        </div>
      </form>
    </section>}

    {page === "cashAdvances" && disbursementTarget && <section className="section-card workspace-request-card">
      <div className="section-heading">
        <div>
          <span className="eyebrow">ACCOUNTING ACTION</span>
          <h2>Record disbursement · {disbursementTarget.reference_no}</h2>
          <p>Enter the amount and date actually disbursed.</p>
        </div>
      </div>
      <form className="workspace-form" onSubmit={submitDisbursement}>
        <div className="row g-3">
          <div className="col-md-4">
            <label className="form-label" htmlFor="disbursement-date">Disbursement date</label>
            <input id="disbursement-date" className="form-control" type="date" value={disbursementForm.date}
              required onChange={(event) => setDisbursementForm({ ...disbursementForm, date: event.target.value })}/>
          </div>
          <div className="col-md-4">
            <label className="form-label" htmlFor="disbursement-amount">Disbursed amount (₱)</label>
            <input id="disbursement-amount" className="form-control" type="number" min="0.01" step="0.01"
              value={disbursementForm.amount} required
              onChange={(event) => setDisbursementForm({ ...disbursementForm, amount: event.target.value })}/>
          </div>
          <div className="col-12 d-flex gap-2">
            <button type="submit" className="btn btn-primary" disabled={disbursementSaving}>
              {disbursementSaving ? "Saving…" : "Confirm disbursement"}
            </button>
            <button type="button" className="btn btn-outline-secondary" disabled={disbursementSaving}
              onClick={() => setDisbursementTarget(null)}>Cancel</button>
          </div>
        </div>
      </form>
    </section>}

    <section className="section-card workspace-records">
      <div className="section-heading">
        <div>
          <span className="eyebrow">RECORDS</span>
          <h2>{content.focus || "Workspace records"}</h2>
          <p>{content.detail || "Records are scoped to your account role."}</p>
        </div>
        <label className="workspace-search">
          <span className="visually-hidden">Search {config.label}</span>
          <input className="form-control" type="search" placeholder="Search records…" value={search}
            onChange={(event) => setSearch(event.target.value)}/>
        </label>
      </div>

      {loading ? <div className="workspace-loading" role="status">Loading {config.label}…</div> : page === "documents" ? (
        documentFolders.length ? <div className="supporting-folder-list">
          {documentFolders.map((folder) => (
            <details className="supporting-folder" key={folder.id}>
              <summary className="supporting-folder-summary">
                <svg className="supporting-folder-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3 5.75A1.75 1.75 0 0 1 4.75 4h4.1c.47 0 .92.19 1.25.52l1.48 1.48h7.67A1.75 1.75 0 0 1 21 7.75v10.5A1.75 1.75 0 0 1 19.25 20H4.75A1.75 1.75 0 0 1 3 18.25z" />
                </svg>
                <span className="supporting-folder-title">
                  <strong>{folder.reference}</strong>
                  <small>{folder.employee || "Employee not available"}</small>
                </span>
                <span className="supporting-folder-count">
                  {folder.documents.length} {folder.documents.length === 1 ? "file" : "files"}
                </span>
                <span className="supporting-folder-chevron" aria-hidden="true" />
              </summary>
              <div className="supporting-folder-files">
                {folder.documents.map((document) => (
                  <div className="supporting-folder-file" key={document.id}>
                    <span className="supporting-file-type" aria-hidden="true">
                      {(document.original_name.split(".").pop() || "FILE").slice(0, 4).toUpperCase()}
                    </span>
                    <span className="supporting-file-details">
                      <strong>{document.original_name}</strong>
                      <small>{documentTypeLabels[document.doc_type] || document.doc_type} · {formatBytes(document.size)}</small>
                    </span>
                    <a className="btn btn-sm btn-outline-secondary" href={new URL(document.file, `${fileBase}/`).href} target="_blank" rel="noreferrer">
                      Open file
                    </a>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </div> : <div className="empty-table supporting-folder-empty">
          <strong>No supporting documents found</strong>
          <span>Files attached to liquidation forms will appear here, grouped by form.</span>
        </div>
      ) : <div className="table-responsive">
        <table className="table app-table align-middle mb-0">
          <thead><tr><th>Reference</th><th>Employee</th><th>Requested</th><th>Cost center</th><th>Purpose</th><th>Requested amount</th><th>Disbursement</th><th>Review note</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {filteredItems.map((advance) => <tr key={advance.id}>
              <td className="fw-semibold">{advance.reference_no}</td>
              <td>{advance.employee_name}</td>
              <td>{advance.request_date}</td>
              <td>{advance.cost_center}</td>
              <td className="workspace-purpose">{advance.purpose}</td>
              <td className="fw-semibold">{formatCurrency(advance.requested_amount)}</td>
              <td>{advance.disbursement_date
                ? <>{advance.disbursement_date}<small className="workspace-secondary">{formatCurrency(advance.disbursed_amount)}</small></>
                : "—"}</td>
              <td>{advance.review_remarks || "—"}</td>
              <td><span className={`status-chip status-${advance.status}`}>{cashAdvanceStatusLabels[advance.status] || advance.status}</span></td>
              <td><div className="d-flex flex-wrap gap-1">
                {(advance.available_actions || []).includes("approve") && <button type="button"
                  className="btn btn-sm btn-outline-success" disabled={Boolean(advanceBusy)}
                  onClick={() => openCashAdvanceDialog(advance, "approve")}>
                  {advanceBusy === `${advance.id}-approve` ? "Working…" : "Approve"}
                </button>}
                {(advance.available_actions || []).includes("reject") && <button type="button"
                  className="btn btn-sm btn-outline-danger" disabled={Boolean(advanceBusy)}
                  onClick={() => openCashAdvanceDialog(advance, "reject")}>
                  {advanceBusy === `${advance.id}-reject` ? "Working…" : "Reject"}
                </button>}
                {(advance.available_actions || []).includes("disburse") && <button type="button"
                  className="btn btn-sm btn-outline-primary" disabled={Boolean(advanceBusy) || disbursementSaving}
                  onClick={() => beginDisbursement(advance)}>Record disbursement</button>}
                {!advance.available_actions?.length && <span className="text-muted small">—</span>}
              </div></td>
            </tr>)}
            {!filteredItems.length && <tr><td className="empty-table" colSpan="10">
              <strong>No cash advance records found</strong><span>Submitted requests will appear here.</span>
            </td></tr>}
          </tbody>
        </table>
      </div>}
    </section>
    {pendingAdvanceAction && <ActionConfirmDialog
      title={`${pendingAdvanceAction.action === "approve" ? "Approve" : "Reject"} cash advance`}
      message={pendingAdvanceAction.action === "reject"
        ? "Add a reason before rejecting this request."
        : "Are you sure you want to approve this cash advance request?"}
      summary={`${pendingAdvanceAction.advance.reference_no} · ${pendingAdvanceAction.advance.employee_name}`}
      requiresRemarks={pendingAdvanceAction.action === "reject"}
      remarksLabel="Rejection reason"
      remarks={advanceRemarks}
      onRemarksChange={(event) => setAdvanceRemarks(event.target.value)}
      error={advanceActionError}
      busy={advanceBusy === `${pendingAdvanceAction.advance.id}-${pendingAdvanceAction.action}`}
      confirmLabel={pendingAdvanceAction.action === "approve" ? "Approve" : "Reject"}
      destructive={pendingAdvanceAction.action === "reject"}
      onCancel={() => { setPendingAdvanceAction(null); setAdvanceRemarks(""); setAdvanceActionError(""); }}
      onConfirm={reviewCashAdvance}
    />}
  </>;
}
