import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { getRolePageContent } from "./roleContent";
import PrintableLiquidation from "./PrintableLiquidation";

const actionLabels = {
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

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function newForm() {
  return {
    date_filed: today(),
    petty_cash_request_fund_no: "",
    cash_advance_no: "",
    disbursement_date: "",
    disbursed_amount: "0",
    cost_center: "",
    expenses: [],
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
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(newForm);
  const [expenseFiles, setExpenseFiles] = useState([]);
  const [receiptOriginalFlags, setReceiptOriginalFlags] = useState([]);
  const receiptInputRefs = useRef([]);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [printItems, setPrintItems] = useState([]);
  const draftItems = items.filter((item) => item.status === "draft");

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
      const remainingFiles = [...expenseFiles];
      try {
        for (const [index, file] of remainingFiles.entries()) {
          if (!file || !liquidation.expenses[index]) continue;
          const document = new FormData();
          document.append("liquidation", liquidation.id);
          document.append("expense", liquidation.expenses[index].id);
          document.append("doc_type", "receipt");
          document.append("file", file);
          await api.post("/documents/", document);
          remainingFiles[index] = null;
          setExpenseFiles([...remainingFiles]);
        }
      } catch (uploadError) {
        setEditingId(liquidation.id);
        setForm({
          ...newForm(),
          ...liquidation,
          expenses: liquidation.expenses || [],
        });
        setReceiptOriginalFlags((current) => (liquidation.expenses || []).map((expense, index) =>
          remainingFiles[index] ? Boolean(current[index]) : Boolean(expense.receipt_attached)
        ));
        setError(`Draft saved, but a receipt could not be uploaded: ${errorMessage(uploadError)}`);
        await load();
        return;
      }
      setForm(newForm());
      setExpenseFiles([]);
      setReceiptOriginalFlags([]);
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
    setExpenseFiles((current) => [...current, null]);
    setReceiptOriginalFlags((current) => [...current, false]);
    setForm((current) => ({
      ...current,
      expenses: [...current.expenses, {
        date: current.date_filed,
        company_client: "",
        purpose: "",
        particulars: "",
        transportation_from: "",
        transportation_to: "",
        amount: "",
        expense_type: categories[0]?.id || "",
        remarks: "",
        receipt_attached: false,
      }],
    }));
  }

  function editLiquidation(item) {
    setEditingId(item.id);
    setForm({
      date_filed: item.date_filed || "",
      petty_cash_request_fund_no: item.petty_cash_request_fund_no || "",
      cash_advance_no: item.cash_advance_no || "",
      disbursement_date: item.disbursement_date || "",
      disbursed_amount: item.disbursed_amount,
      cost_center: item.cost_center,
      expenses: (item.expenses || []).map((expense) => ({
        ...expense,
        expense_type: expense.expense_type,
      })),
    });
    setExpenseFiles((item.expenses || []).map(() => null));
    setReceiptOriginalFlags((item.expenses || []).map((expense) => Boolean(expense.receipt_attached)));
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

  function removeReceiptFile(index) {
    setExpenseFiles((current) => current.map((file, fileIndex) => fileIndex === index ? null : file));
    changeExpense(index, "receipt_attached", Boolean(receiptOriginalFlags[index]));
    if (receiptInputRefs.current[index]) receiptInputRefs.current[index].value = "";
  }

  async function performAction(item, action) {
    let remarks = "";
    if (action === "return" || action === "reject") {
      const answer = window.prompt(`${actionLabels[action]} this liquidation. Enter remarks:`);
      if (answer === null) return;
      remarks = answer.trim();
      if (!remarks) {
        setError("Remarks are required for return or rejection.");
        return;
      }
    } else if (!window.confirm(`${actionLabels[action]} ${item.reference_no}?`)) {
      return;
    }

    setError("");
    setNotice("");
    setBusyAction(`${item.id}-${action}`);
    try {
      await api.post(`/liquidations/${item.id}/transition/`, { action, remarks });
      setNotice(`${item.reference_no}: ${actionLabels[action].toLowerCase()} complete.`);
      await load();
    } catch (requestError) {
      setError(errorMessage(requestError));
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
      <p className="text-muted small">Drafts may be saved before details are complete. Date filed, cost center, and a complete expense row are required to submit. Receipt files are optional.</p>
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
        <button type="button" className="btn btn-sm btn-outline-success" onClick={addExpense}>Add expense</button>
      </div>
      <p className="text-muted small mt-2 mb-1">Date, company / client, purpose, particulars, amount, and expense type are required when submitting.</p>
      {form.expenses.map((expense, index) => <div className="border rounded p-3 mt-2" key={index}>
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
          <div className="col-md-4"><label className="form-label">Receipt file</label><input ref={(element) => { receiptInputRefs.current[index] = element; }} className="form-control" type="file" accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx" onChange={(event) => {
            const file = event.target.files?.[0] || null;
            if (!file) return;
            if (!expenseFiles[index]) {
              setReceiptOriginalFlags((current) => current.map((flag, fileIndex) => fileIndex === index ? Boolean(expense.receipt_attached) : flag));
            }
            setExpenseFiles((current) => current.map((existing, fileIndex) => fileIndex === index ? file : existing));
            changeExpense(index, "receipt_attached", true);
          }}/>
            {expenseFiles[index] && <button type="button" className="btn btn-sm btn-outline-danger mt-2" onClick={() => removeReceiptFile(index)}>Remove file</button>}
          </div>
          <div className="col-md-2 d-flex align-items-end"><label className="form-check-label pb-2"><input className="form-check-input me-2" type="checkbox" checked={expense.receipt_attached} onChange={(event) => {
            const checked = event.target.checked;
            setReceiptOriginalFlags((current) => current.map((flag, fileIndex) => fileIndex === index ? checked : flag));
            if (!checked) {
              setExpenseFiles((current) => current.map((file, fileIndex) => fileIndex === index ? null : file));
              if (receiptInputRefs.current[index]) receiptInputRefs.current[index].value = "";
            }
            changeExpense(index, "receipt_attached", checked);
          }}/>Receipt attached</label></div>
          <div className="col-md-2 d-flex align-items-end"><button type="button" className="btn btn-outline-danger" onClick={() => {
            setForm((current) => ({ ...current, expenses: current.expenses.filter((_, expenseIndex) => expenseIndex !== index) }));
            setExpenseFiles((current) => current.filter((_, fileIndex) => fileIndex !== index));
            setReceiptOriginalFlags((current) => current.filter((_, fileIndex) => fileIndex !== index));
            receiptInputRefs.current = receiptInputRefs.current.filter((_, fileIndex) => fileIndex !== index);
          }}>Remove</button></div>
        </div>
      </div>)}
      <div className="d-flex gap-2 mt-3">
        <button className="btn btn-success" type="submit" disabled={busy}>{busy ? "Saving…" : editingId ? "Update draft" : "Save draft"}</button>
        {editingId && <button className="btn btn-outline-secondary" type="button" onClick={() => { setEditingId(null); setForm(newForm()); setExpenseFiles([]); setReceiptOriginalFlags([]); receiptInputRefs.current = []; }}>Cancel edit</button>}
      </div>
    </form>}

    <h5 className="no-print">{content.listTitle}</h5>
    <div className="table-responsive no-print">
      <table className="table table-striped align-middle">
        <thead><tr><th>Reference</th><th>Employee</th><th>Filed</th><th>Disbursed</th><th>Expenses</th><th>Return</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          {items.map((item) => <tr key={item.id}>
            <td>{item.reference_no}</td><td>{item.employee_name}</td><td>{item.date_filed}</td>
            <td>₱{item.disbursed_amount}</td><td>₱{item.total_expense}</td><td>₱{item.amount_returned}</td>
            <td>{item.status.replaceAll("_", " ")}</td>
            <td><div className="d-flex flex-wrap gap-1">
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setPrintItems([item])}>Preview / Print</button>
              {(item.available_actions || []).some((action) => ["submit", "resubmit"].includes(action)) && <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => editLiquidation(item)}>Edit</button>}
              {(item.available_actions || []).map((action) => <button
                type="button"
                className={`btn btn-sm ${action === "reject" || action === "return" ? "btn-outline-danger" : "btn-outline-success"}`}
                disabled={Boolean(busyAction)}
                key={action}
                onClick={() => performAction(item, action)}
              >{busyAction === `${item.id}-${action}` ? "Working…" : actionLabels[action] || action}</button>)}
            </div></td>
          </tr>)}
          {!items.length && <tr><td className="text-muted py-3" colSpan="8">No liquidation records yet.</td></tr>}
        </tbody>
      </table>
    </div>
    {printItems.length > 0 && <PrintableLiquidation items={printItems} onClose={closePrint}/>}
  </>;
}
