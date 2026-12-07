import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/client";
import { useAuth } from "../auth/AuthContext";
import ActionConfirmDialog from "../components/ActionConfirmDialog";
import { attachmentTypes } from "../attachmentTypes";
import { getRolePageContent } from "./roleContent";
import PrintableLiquidation from "./PrintableLiquidation";

const actionLabels = {
  delete_draft: "Delete draft",
  submit: "Submit",
  start_review: "Start review",
  return: "Return",
  resubmit: "Resubmit",
  reject: "Reject",
  check: "Check",
  await_settlement: "Await settlement",
  settle: "Settle",
  send_to_audit: "Send to audit",
  approve: "Approve",
  complete: "Complete",
};

const liquidationStatusOrder = [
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

const liquidationStatusLabels = {
  draft: "Draft",
  submitted: "Submitted",
  under_review: "Under review",
  returned: "Returned for correction",
  resubmitted: "Resubmitted",
  checked: "Checked",
  awaiting_settlement: "Awaiting settlement",
  settled: "Settled",
  for_audit: "For audit",
  approved: "Approved",
  rejected: "Rejected",
  completed: "Completed",
};

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function newExpense(date = today(), expenseType = "") {
  return {
    date,
    company_client: "",
    purpose: "",
    particulars: "",
    transportation_from: "",
    transportation_to: "",
    amount: "",
    expense_type: expenseType,
    remarks: "",
    receipt_attached: false,
  };
}

function hasReceiptDocument(documents, expenseId) {
  return documents.some((document) => document.doc_type === "receipt" && document.expense === expenseId);
}

function newForm(expenseType = "") {
  const dateFiled = today();
  return {
    date_filed: dateFiled,
    petty_cash_request_fund_no: "",
    cash_advance_no: "",
    disbursement_date: "",
    disbursed_amount: "0",
    cost_center: "",
    expenses: [newExpense(dateFiled, expenseType)],
  };
}

function liquidationPayload(form) {
  return {
    ...form,
    date_filed: form.date_filed || null,
    disbursement_date: form.disbursement_date || null,
    expenses: form.expenses.map((expense) => ({
      ...expense,
      date: expense.date || null,
      company_client: expense.company_client || "",
      purpose: expense.purpose || "",
      particulars: expense.particulars || "",
      amount: expense.amount === "" ? null : expense.amount,
      expense_type: expense.expense_type || null,
    })),
  };
}

function errorMessage(error) {
  const data = error.response?.data;
  if (!data) return "Request failed. Please try again.";
  if (typeof data === "string") return data;
  return Object.entries(data).map(([field, messages]) =>
    `${field}: ${Array.isArray(messages) ? messages.join(", ") : JSON.stringify(messages)}`
  ).join(" · ");
}

export default function Liquidations() {
  const { user } = useAuth();
  const content = getRolePageContent("liquidations", user?.role);
  const canCreateDraft = user?.role === "employee";
  const [items, setItems] = useState([]);
  const groupedItems = items.reduce((groups, item) => {
    const group = groups.get(item.status) || [];
    group.push(item);
    groups.set(item.status, group);
    return groups;
  }, new Map());
  const statusGroups = [
    ...liquidationStatusOrder.filter((status) => groupedItems.has(status)),
    ...Array.from(groupedItems.keys()).filter((status) => !liquidationStatusOrder.includes(status)),
  ].map((status) => ({
    status,
    label: liquidationStatusLabels[status] || status.replaceAll("_", " "),
    items: groupedItems.get(status),
  }));
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(newForm);
  const [expenseFiles, setExpenseFiles] = useState([[]]);
  const [attachmentFiles, setAttachmentFiles] = useState({});
  const [receiptOriginalFlags, setReceiptOriginalFlags] = useState([false]);
  const receiptInputRefs = useRef([]);
  const attachmentInputRefs = useRef({});
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [pendingAction, setPendingAction] = useState(null);
  const [actionRemarks, setActionRemarks] = useState("");
  const [actionError, setActionError] = useState("");
  const [printItems, setPrintItems] = useState([]);
  const draftItems = items.filter((item) => item.status === "draft");
  const editingItem = items.find((item) => item.id === editingId);
  const attachedDocuments = editingItem?.documents || [];
  const attachedDocumentTypes = new Set(attachedDocuments.map((document) => document.doc_type));
  const attachedDocumentCounts = new Map();
  for (const document of attachedDocuments) {
    attachedDocumentCounts.set(document.doc_type, (attachedDocumentCounts.get(document.doc_type) || 0) + 1);
  }
  const attachedChecklistCount = attachmentTypes.filter(({ type }) =>
    attachedDocumentTypes.has(type) ||
    Boolean(attachmentFiles[type]?.length) ||
    (type === "receipt" && expenseFiles.some((files) => files.length > 0))
  ).length;

  const load = useCallback(async () => {
    const [liquidations, expenseCategories] = await Promise.all([
      api.get("/liquidations/"),
      api.get("/expense-categories/"),
    ]);
    setItems(liquidations.data.results || liquidations.data);
    setCategories(expenseCategories.data.results || expenseCategories.data);
  }, []);
  const closePrint = useCallback(() => setPrintItems([]), []);

  useEffect(() => {
    load().catch(() => setError("Could not load records. Ensure your account is linked to an Employee profile."));
  }, [load]);

  async function create(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const response = editingId
        ? await api.patch(`/liquidations/${editingId}/`, liquidationPayload(form))
        : await api.post("/liquidations/", liquidationPayload(form));
      const liquidation = response.data;
      const remainingFiles = expenseFiles.map((files) => [...files]);
      const remainingAttachmentFiles = Object.fromEntries(
        Object.entries(attachmentFiles).map(([type, files]) => [type, [...files]])
      );
      try {
        for (const [index, files] of remainingFiles.entries()) {
          if (!liquidation.expenses[index]) continue;
          while (files.length) {
            const document = new FormData();
            document.append("liquidation", liquidation.id);
            document.append("expense", liquidation.expenses[index].id);
            document.append("doc_type", "receipt");
            document.append("file", files[0]);
            await api.post("/documents/", document);
            files.shift();
            setExpenseFiles(remainingFiles.map((remaining) => [...remaining]));
          }
        }
        for (const [docType, files] of Object.entries(remainingAttachmentFiles)) {
          while (files.length) {
            const document = new FormData();
            document.append("liquidation", liquidation.id);
            document.append("doc_type", docType);
            document.append("file", files[0]);
            await api.post("/documents/", document);
            files.shift();
            setAttachmentFiles(Object.fromEntries(
              Object.entries(remainingAttachmentFiles).map(([type, remaining]) => [type, [...remaining]])
            ));
          }
        }
      } catch (uploadError) {
        setEditingId(liquidation.id);
        setForm({
          ...newForm(),
          ...liquidation,
          expenses: liquidation.expenses || [],
        });
        setReceiptOriginalFlags((current) => (liquidation.expenses || []).map((expense, index) =>
          remainingFiles[index]?.length ? Boolean(current[index]) : Boolean(expense.receipt_attached)
        ));
        setExpenseFiles(remainingFiles.map((files) => [...files]));
        setAttachmentFiles(remainingAttachmentFiles);
        setError(`Draft saved, but an attachment could not be uploaded: ${errorMessage(uploadError)}`);
        await load();
        return;
      }
      setForm(newForm(categories[0]?.id || ""));
      setExpenseFiles([[]]);
      setAttachmentFiles({});
      setReceiptOriginalFlags([false]);
      receiptInputRefs.current = [];
      setEditingId(null);
      setNotice(editingId ? "Draft updated." : "Draft saved.");
      await load();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  function addExpense() {
    setExpenseFiles((current) => [...current, []]);
    setReceiptOriginalFlags((current) => [...current, false]);
    setForm((current) => ({
      ...current,
      expenses: [...current.expenses, newExpense(current.date_filed, categories[0]?.id || "")],
    }));
    requestAnimationFrame(() => {
      const expenseIndex = form.expenses.length;
      const expenseCard = document.getElementById(`expense-item-${expenseIndex}`);
      expenseCard?.scrollIntoView({ behavior: "smooth", block: "center" });
      expenseCard?.querySelector("input")?.focus({ preventScroll: true });
    });
  }

  function editLiquidation(item) {
    const savedDocuments = item.documents || [];
    const savedExpenses = (item.expenses || []).map((expense) => ({
      ...expense,
      expense_type: expense.expense_type,
      receipt_attached: hasReceiptDocument(savedDocuments, expense.id),
    }));
    const expenses = savedExpenses.length
      ? savedExpenses
      : [newExpense(item.date_filed || today(), categories[0]?.id || "")];
    setEditingId(item.id);
    setForm({
      date_filed: item.date_filed || "",
      petty_cash_request_fund_no: item.petty_cash_request_fund_no || "",
      cash_advance_no: item.cash_advance_no || "",
      disbursement_date: item.disbursement_date || "",
      disbursed_amount: item.disbursed_amount,
      cost_center: item.cost_center,
      expenses,
    });
    setExpenseFiles(expenses.map(() => []));
    setAttachmentFiles({});
    setReceiptOriginalFlags(expenses.map((expense) => hasReceiptDocument(savedDocuments, expense.id)));
    receiptInputRefs.current = [];
    setError("");
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function changeExpense(index, key, value) {
    setForm((current) => ({
      ...current,
      expenses: current.expenses.map((expense, expenseIndex) =>
        expenseIndex === index ? { ...expense, [key]: value } : expense
      ),
    }));
  }

  function removeReceiptFile(expenseIndex, fileIndex) {
    const remaining = expenseFiles[expenseIndex].filter((_, index) => index !== fileIndex);
    setExpenseFiles((current) => current.map((files, index) => index === expenseIndex ? remaining : files));
    changeExpense(expenseIndex, "receipt_attached", Boolean(remaining.length || receiptOriginalFlags[expenseIndex]));
    if (receiptInputRefs.current[expenseIndex]) receiptInputRefs.current[expenseIndex].value = "";
  }

  function openActionDialog(item, action) {
    setPendingAction({ item, action });
    setActionRemarks("");
    setActionError("");
    setError("");
  }

  async function performAction(event) {
    event.preventDefault();
    if (!pendingAction) return;
    const { item, action } = pendingAction;
    const remarks = actionRemarks.trim();
    if (["return", "reject"].includes(action) && !remarks) {
      setActionError("Remarks are required for return or rejection.");
      return;
    }
    setError("");
    setActionError("");
    setNotice("");
    setBusyAction(`${item.id}-${action}`);
    try {
      if (action === "delete_draft") {
        await api.delete(`/liquidations/${item.id}/`);
        setNotice(`${item.reference_no}: draft deleted.`);
      } else {
        await api.post(`/liquidations/${item.id}/transition/`, { action, remarks });
        setNotice(`${item.reference_no}: ${actionLabels[action].toLowerCase()} complete.`);
      }
      setPendingAction(null);
      setActionRemarks("");
      await load();
    } catch (requestError) {
      const message = errorMessage(requestError);
      setError(message);
      setActionError(message);
    } finally {
      setBusyAction("");
    }
  }

  return <>
    <div className="page-heading">
      <div><h3>{content.title}</h3><p className="text-muted">{content.description}</p></div>
      {draftItems.length > 0 && <button
        type="button"
        className="btn btn-outline-secondary no-print"
        onClick={() => setPrintItems(draftItems)}
      >Preview / Print all drafts ({draftItems.length})</button>}
    </div>

    {error && <div className="alert alert-warning no-print">{error}</div>}
    {notice && <div className="alert alert-success no-print">{notice}</div>}

    {canCreateDraft && <form className="card p-3 mb-4 no-print" onSubmit={create}>
      <h5>{content.formTitle}</h5>
      <p className="text-muted small">At least one expense row is required. Drafts may be saved before details are complete. Date filed, cost center, and a complete expense row are required to submit. Receipt files are optional.</p>
      <div className="row g-2">
        <div className="col-md-4"><label className="form-label">Name</label><input className="form-control" value={user?.full_name || ""} readOnly/></div>
        <div className="col-md-4"><label className="form-label">Designation</label><input className="form-control" value={user?.designation || ""} readOnly/></div>
        <div className="col-md-4"><label className="form-label">Department</label><input className="form-control" value={user?.department || ""} readOnly/></div>
        <div className="col-md-4"><label className="form-label">Petty Cash Request Fund No.</label><input className="form-control" value={form.petty_cash_request_fund_no} onChange={(event) => setForm({ ...form, petty_cash_request_fund_no: event.target.value })}/></div>
        <div className="col-md-4"><label className="form-label">Cash Advance No.</label><input className="form-control" value={form.cash_advance_no} onChange={(event) => setForm({ ...form, cash_advance_no: event.target.value })}/></div>
        <div className="col-md-4"><label className="form-label">Date Filed</label><input className="form-control" type="date" value={form.date_filed || ""} onChange={(event) => setForm({ ...form, date_filed: event.target.value || null })}/></div>
        <div className="col-md-4"><label className="form-label">Disbursement Date</label><input className="form-control" type="date" value={form.disbursement_date} onChange={(event) => setForm({ ...form, disbursement_date: event.target.value || null })}/></div>
        <div className="col-md-4"><label className="form-label">Disbursed Amount (₱)</label><input className="form-control" type="number" min="0" step=".01" value={form.disbursed_amount} onChange={(event) => setForm({ ...form, disbursed_amount: event.target.value })}/></div>
        <div className="col-md-4"><label className="form-label">Cost Center</label><input className="form-control" value={form.cost_center} onChange={(event) => setForm({ ...form, cost_center: event.target.value })}/></div>
      </div>

      <div className="d-flex justify-content-between align-items-center mt-4">
        <h6 className="mb-0">Expense Items</h6>
      </div>
      <p className="text-muted small mt-2 mb-1">Date, company / client, purpose, particulars, amount, and expense type are required when submitting.</p>
      {form.expenses.map((expense, index) => <div className="border rounded p-3 mt-2 expense-item-card" id={`expense-item-${index}`} key={index}>
        <div className="d-flex justify-content-between align-items-center mb-2">
          <strong>Expense {index + 1}</strong>
        </div>
        <div className="row g-2">
          <div className="col-md-3"><label className="form-label">Date</label><input className="form-control" type="date" value={expense.date || ""} onChange={(event) => changeExpense(index, "date", event.target.value || null)}/></div>
          <div className="col-md-3"><label className="form-label">Company / Client</label><input className="form-control" value={expense.company_client || ""} onChange={(event) => changeExpense(index, "company_client", event.target.value)}/></div>
          <div className="col-md-3"><label className="form-label">Purpose</label><input className="form-control" value={expense.purpose || ""} onChange={(event) => changeExpense(index, "purpose", event.target.value)}/></div>
          <div className="col-md-3"><label className="form-label">Particulars</label><input className="form-control" value={expense.particulars || ""} onChange={(event) => changeExpense(index, "particulars", event.target.value)}/></div>
          <div className="col-md-3"><label className="form-label">Transportation From</label><input className="form-control" value={expense.transportation_from} onChange={(event) => changeExpense(index, "transportation_from", event.target.value)}/></div>
          <div className="col-md-3"><label className="form-label">Transportation To</label><input className="form-control" value={expense.transportation_to} onChange={(event) => changeExpense(index, "transportation_to", event.target.value)}/></div>
          <div className="col-md-2"><label className="form-label">Amount (₱)</label><input className="form-control" type="number" min="0" step=".01" value={expense.amount ?? ""} onChange={(event) => changeExpense(index, "amount", event.target.value)}/></div>
          <div className="col-md-4"><label className="form-label">Expense Type</label><select className="form-select" value={expense.expense_type || ""} onChange={(event) => changeExpense(index, "expense_type", event.target.value)}><option value="">Choose category</option>{categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select></div>
          <div className="col-md-8"><label className="form-label">Remarks</label><input className="form-control" value={expense.remarks} onChange={(event) => changeExpense(index, "remarks", event.target.value)}/></div>
          <div className="col-md-2 d-flex align-items-end"><label className="form-check-label pb-2"><input className="form-check-input me-2" type="checkbox" checked={Boolean(expenseFiles[index]?.length || (expense.id && hasReceiptDocument(attachedDocuments, expense.id)))} disabled readOnly/>Receipt attached</label></div>
          {form.expenses.length > 1 && <div className="col-md-2 d-flex align-items-end"><button type="button" className="btn btn-outline-danger" onClick={() => {
            setForm((current) => ({ ...current, expenses: current.expenses.filter((_, expenseIndex) => expenseIndex !== index) }));
            setExpenseFiles((current) => current.filter((_, fileIndex) => fileIndex !== index));
            setReceiptOriginalFlags((current) => current.filter((_, fileIndex) => fileIndex !== index));
            receiptInputRefs.current = receiptInputRefs.current.filter((_, fileIndex) => fileIndex !== index);
          }}>Remove</button></div>}
        </div>
      </div>)}
      <button type="button" className="expense-add-below btn btn-outline-success w-100 mt-2" onClick={addExpense}>
        + Add another expense below
      </button>
      <details className="attachment-checklist-collapse mt-4">
        <summary id="attachment-checklist-title">
          <span className="attachment-checklist-title">Attachment Checklist</span>
          <span className="attachment-checklist-count">
            {attachedChecklistCount} of {attachmentTypes.length} types attached
          </span>
          <span className="attachment-checklist-chevron" aria-hidden="true" />
        </summary>
        <p className="text-muted small">Checks reflect documents attached to this liquidation. Upload receipts under item 2; each file stays linked to its expense.</p>
        <div className="attachment-form-list">
          {attachmentTypes.map(({ type, label }, index) => {
            const savedCount = attachedDocumentCounts.get(type) || 0;
            const selectedFiles = type === "receipt" ? [] : attachmentFiles[type] || [];
            const receiptSelected = type === "receipt" && expenseFiles.some((files) => files.length > 0);
            const checked = attachedDocumentTypes.has(type) || selectedFiles.length > 0 || receiptSelected;
            const receiptFileCount = expenseFiles.reduce((count, files) => count + files.length, 0);
            const status = [
              savedCount ? `${savedCount} file${savedCount === 1 ? "" : "s"} attached` : "",
              selectedFiles.length ? `${selectedFiles.map((file) => file.name).join(", ")} selected` : "",
              receiptSelected ? `${receiptFileCount} new receipt${receiptFileCount === 1 ? "" : "s"} selected` : "",
            ].filter(Boolean).join(" · ") || (type === "receipt" ? "No receipt file attached" : "No file attached");

            return <div className="attachment-form-row" key={type}>
              <label className="form-check attachment-form-check">
                <input className="form-check-input" type="checkbox" checked={checked} disabled/>
                <span className="form-check-label">{index + 1}. {label}</span>
              </label>
              <div className={`attachment-form-upload${type === "receipt" ? " attachment-form-upload-receipt" : ""}`}>
                <span className="attachment-form-status">{status}</span>
                {type === "receipt" ? <div className="attachment-form-receipts">
                  {form.expenses.map((expense, expenseIndex) => <div className="attachment-form-receipt" key={expense.id || expenseIndex}>
                    <label className="attachment-form-receipt-label" htmlFor={`receipt-file-${expenseIndex}`}>Receipt file · Expense {expenseIndex + 1}</label>
                    <input
                      ref={(element) => { receiptInputRefs.current[expenseIndex] = element; }}
                      id={`receipt-file-${expenseIndex}`}
                      className="attachment-form-file-input"
                      type="file"
                      multiple
                      accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx"
                      aria-label={`Receipt file for expense ${expenseIndex + 1}`}
                      onChange={(event) => {
                        const files = Array.from(event.target.files || []);
                        if (!files.length) return;
                        setExpenseFiles((current) => current.map((existing, fileIndex) =>
                          fileIndex === expenseIndex ? [...existing, ...files] : existing
                        ));
                        changeExpense(expenseIndex, "receipt_attached", true);
                        event.target.value = "";
                      }}
                    />
                    <div className="attachment-form-picker">
                      <button type="button" className="btn btn-sm btn-outline-secondary attachment-form-picker-button" onClick={() => receiptInputRefs.current[expenseIndex]?.click()}>
                        Choose Files
                      </button>
                      <span className="attachment-form-status">
                        {expenseFiles[expenseIndex].length
                          ? `${expenseFiles[expenseIndex].length} file${expenseFiles[expenseIndex].length === 1 ? "" : "s"} selected`
                          : "No files selected"}
                      </span>
                    </div>
                    {expenseFiles[expenseIndex].length > 0 && <div className="attachment-form-receipt-files">
                      {expenseFiles[expenseIndex].map((file, fileIndex) => <div className="attachment-form-selected-file" key={`${file.name}-${file.lastModified}-${fileIndex}`}>
                        <span className="attachment-form-status">{file.name}</span>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => removeReceiptFile(expenseIndex, fileIndex)}
                        >Remove</button>
                      </div>)}
                    </div>}
                  </div>)}
                </div> : <>
                  <input
                    ref={(element) => { attachmentInputRefs.current[type] = element; }}
                    className="attachment-form-file-input"
                    type="file"
                    multiple
                    accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx"
                    aria-label={`Upload ${label}`}
                    onChange={(event) => {
                      const files = Array.from(event.target.files || []);
                      if (files.length) {
                        setAttachmentFiles((current) => ({
                          ...current,
                          [type]: [...(current[type] || []), ...files],
                        }));
                      }
                      event.target.value = "";
                    }}
                  />
                  <div className="attachment-form-picker">
                    <button type="button" className="btn btn-sm btn-outline-secondary attachment-form-picker-button" onClick={() => attachmentInputRefs.current[type]?.click()}>
                      Choose Files
                    </button>
                    <span className="attachment-form-status">
                      {selectedFiles.length
                        ? `${selectedFiles.length} file${selectedFiles.length === 1 ? "" : "s"} selected`
                        : "No files selected"}
                    </span>
                  </div>
                  {selectedFiles.map((file, fileIndex) => <div className="attachment-form-selected-file" key={`${file.name}-${file.lastModified}-${fileIndex}`}>
                    <span className="attachment-form-status">{file.name}</span>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => setAttachmentFiles((current) => ({
                        ...current,
                        [type]: (current[type] || []).filter((_, index) => index !== fileIndex),
                      }))}
                    >Remove</button>
                  </div>)}
                </>}
              </div>
            </div>;
          })}
        </div>
      </details>
      <div className="d-flex gap-2 mt-3">
        <button className="btn btn-success" type="submit" disabled={busy}>{busy ? "Saving…" : editingId ? "Update draft" : "Save draft"}</button>
        {editingId && <button className="btn btn-outline-secondary" type="button" onClick={() => { setEditingId(null); setForm(newForm(categories[0]?.id || "")); setExpenseFiles([[]]); setAttachmentFiles({}); setReceiptOriginalFlags([false]); receiptInputRefs.current = []; }}>Cancel edit</button>}
      </div>
    </form>}

    <h5 className="no-print">{content.listTitle}</h5>
    <div className="table-responsive no-print">
      <table className="table table-striped align-middle">
        <thead><tr><th>Reference</th><th>Employee</th><th>Filed</th><th>Disbursed</th><th>Expenses</th><th>Return</th><th>Status</th><th>Actions</th></tr></thead>
        {statusGroups.map((group) => <tbody key={group.status}>
          <tr className="liquidation-status-group-heading">
            <th colSpan="8">
              <span className={`status-chip status-${group.status}`}>{group.label}</span>
              <span className="liquidation-status-group-count">{group.items.length} {group.items.length === 1 ? "record" : "records"}</span>
            </th>
          </tr>
          {group.items.map((item) => <tr key={item.id}>
            <td>{item.reference_no}</td><td>{item.employee_name}</td><td>{item.date_filed}</td>
            <td>₱{item.disbursed_amount}</td><td>₱{item.total_expense}</td><td>₱{item.amount_returned}</td>
            <td>{item.status.replaceAll("_", " ")}</td>
            <td><div className="d-flex flex-wrap gap-1">
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setPrintItems([item])}>Preview / Print</button>
              {(item.available_actions || []).some((action) => ["submit", "resubmit"].includes(action)) && <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => editLiquidation(item)}>Edit</button>}
              {canCreateDraft && item.status === "draft" && <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                disabled={Boolean(busyAction)}
                onClick={() => openActionDialog(item, "delete_draft")}
              >Delete draft</button>}
              {(item.available_actions || []).map((action) => <button
                type="button"
                className={`btn btn-sm ${action === "reject" || action === "return" ? "btn-outline-danger" : "btn-outline-success"}`}
                disabled={Boolean(busyAction)}
                key={action}
                onClick={() => openActionDialog(item, action)}
              >{busyAction === `${item.id}-${action}` ? "Working…" : actionLabels[action] || action}</button>)}
            </div></td>
          </tr>)}
        </tbody>)}
        {!items.length && <tbody><tr><td className="text-muted py-3" colSpan="8">No liquidation records yet.</td></tr></tbody>}
      </table>
    </div>
    {pendingAction && <ActionConfirmDialog
      title={pendingAction.action === "delete_draft"
        ? "Delete draft liquidation"
        : `${actionLabels[pendingAction.action] || pendingAction.action} liquidation`}
      message={pendingAction.action === "delete_draft"
        ? "This permanently deletes the draft and its expense items. This action cannot be undone."
        : ["return", "reject"].includes(pendingAction.action)
          ? `Add a reason before you ${pendingAction.action} this liquidation.`
          : `Confirm ${actionLabels[pendingAction.action]} for this liquidation?`}
      summary={`${pendingAction.item.reference_no} · ${pendingAction.item.employee_name}`}
      requiresRemarks={["return", "reject"].includes(pendingAction.action)}
      remarksLabel={pendingAction.action === "return" ? "Return reason" : "Rejection reason"}
      remarks={actionRemarks}
      onRemarksChange={(event) => setActionRemarks(event.target.value)}
      error={actionError}
      busy={busyAction === `${pendingAction.item.id}-${pendingAction.action}`}
      confirmLabel={actionLabels[pendingAction.action] || "Confirm"}
      destructive={["delete_draft", "return", "reject"].includes(pendingAction.action)}
      onCancel={() => { setPendingAction(null); setActionRemarks(""); setActionError(""); }}
      onConfirm={performAction}
    />}
    {printItems.length > 0 && <PrintableLiquidation items={printItems} onClose={closePrint}/>}
  </>;
}
