import { useEffect } from "react";

const attachmentLabels = [
  "ITINERARY FORM",
  "OFFICIAL / SERVICE INVOICE RECEIPT / ACKNOWLEDGEMENT RECEIPT",
  "STATEMENT OF ACCOUNT",
  "SALES INVOICE / BILLING INVOICE",
  "MINUTES OF MEETING",
  "SERVICE REPORT",
  "OCULAR INSPECTION REPORT",
  "PETTY CASH FUND REQUEST",
  "PETTY CASH VOUCHER",
  "CASH ADVANCE REQUEST FORM",
  "REQUEST FOR PAYMENT",
];

const approvalSections = [
  ["prepared", "Prepared by"],
  ["checked", "Checked by (Accounting)"],
  ["received", "Received by (for Reimbursement)"],
  ["audited", "Audited by (Accounting)"],
];

function displayDate(value, month = "short") {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-US", { month, day: "2-digit", year: "numeric" });
}

function displayAmount(value) {
  const amount = Number(value);
  return (Number.isFinite(amount) ? amount : 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const ones = ["", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE",
  "TEN", "ELEVEN", "TWELVE", "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN",
  "EIGHTEEN", "NINETEEN"];
const tens = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"];
const scales = [[1_000_000_000, "BILLION"], [1_000_000, "MILLION"], [1_000, "THOUSAND"]];

function belowThousand(value) {
  const parts = [];
  if (value >= 100) {
    parts.push(`${ones[Math.floor(value / 100)]} HUNDRED`);
    value %= 100;
  }
  if (value >= 20) {
    parts.push(`${tens[Math.floor(value / 10)]}${value % 10 ? `-${ones[value % 10]}` : ""}`);
  } else if (value) {
    parts.push(ones[value]);
  }
  return parts.join(" ");
}

function amountInWords(value) {
  const cents = Math.round((Number(value) || 0) * 100);
  let pesos = Math.floor(cents / 100);
  const centavos = cents % 100;
  const parts = [];
  for (const [scale, label] of scales) {
    if (pesos >= scale) {
      parts.push(`${belowThousand(Math.floor(pesos / scale))} ${label}`);
      pesos %= scale;
    }
  }
  if (pesos) parts.push(belowThousand(pesos));
  const text = `${parts.join(" ") || "ZERO"} ${Math.floor(cents / 100) === 1 ? "PESO" : "PESOS"}`;
  return `${text}${centavos ? ` AND ${String(centavos).padStart(2, "0")}/100` : ""} ONLY`;
}

function sumAmounts(items, field) {
  return items.reduce((total, item) => total + Math.round((Number(item[field]) || 0) * 100), 0) / 100;
}

function latestApproval(approvals, section) {
  return (approvals || [])
    .filter((approval) => approval.section === section)
    .sort((left, right) => new Date(right.acted_at) - new Date(left.acted_at))[0];
}

export default function PrintableLiquidation({ items, onClose }) {
  const isBulkPreview = items.length > 1;
  const item = items[0];
  const totals = {
    disbursed: sumAmounts(items, "disbursed_amount"),
    expenses: sumAmounts(items, "total_expense"),
    returned: sumAmounts(items, "amount_returned"),
    reimbursed: sumAmounts(items, "amount_to_be_reimbursed"),
  };
  const expensesInWords = isBulkPreview ? amountInWords(totals.expenses) : item.total_expense_in_words;
  const settlementInWords = isBulkPreview
    ? amountInWords(totals.returned + totals.reimbursed)
    : item.settlement_in_words;
  const approvals = items.flatMap((record) => record.approvals || []);
  const allExpenses = items.flatMap((record) => record.expenses || []);

  useEffect(() => {
    const finish = () => document.body.classList.remove("printing-liquidation");
    window.addEventListener("afterprint", finish);
    return () => {
      document.body.classList.remove("printing-liquidation");
      window.removeEventListener("afterprint", finish);
    };
  }, []);

  function printDocument() {
    document.body.classList.add("printing-liquidation");
    window.print();
  }

  return (
    <div className="preview-overlay" role="dialog" aria-modal="true" aria-label={isBulkPreview ? "Consolidated draft liquidation preview" : "Liquidation form preview"}>
      <div className="preview-toolbar no-print">
        <strong>{isBulkPreview ? `Consolidated liquidation preview (${items.length} drafts)` : "Liquidation form preview"}</strong>
        <div className="d-flex gap-2">
          <button type="button" className="btn btn-outline-secondary" onClick={onClose}>Close preview</button>
          <button type="button" className="btn btn-success" onClick={printDocument}>Print / Save as PDF</button>
        </div>
      </div>
      <div className="preview-scroll">
        <article className="print-document">
          <section className="print-page">
            <header className="print-company-header">
              <div className="print-brand">
                <strong>Maptech</strong>
                <span>INFORMATION SOLUTIONS INC.</span>
                <small>Version 09.22.2026</small>
              </div>
              <address>
                <b>MAPTECH INFORMATION SOLUTIONS INC.</b>
                <br />8 (Old) 5 (New) P. Gomez St.
                <br />San Isidro Village, Concepcion Uno,
                <br />Marikina City, 1807, Second District, Philippines
                <br />VAT REG TIN No.: 605-700-757-0000
                <br />(02) 8800-5399
                <br />www.maptechisi.com.ph
              </address>
            </header>

            <div className="print-title-row">
              <h1>{isBulkPreview ? "CONSOLIDATED LIQUIDATION FORM" : "LIQUIDATION FORM"}</h1>
              <div className="print-reference-fields">
                <div>Petty Cash Request Fund No.: <b>{isBulkPreview ? "Multiple - see included drafts" : item.petty_cash_request_fund_no || ""}</b></div>
                <div>Cash Advance No.: <b>{isBulkPreview ? "Multiple - see included drafts" : item.cash_advance_no || ""}</b></div>
              </div>
            </div>

            <div className="print-meta-grid">
              <div><span>Name:</span><b>{isBulkPreview ? "Multiple - see included drafts" : item.employee_name}</b></div>
              <div><span>Date Filed:</span><b>{isBulkPreview ? "Multiple - see included drafts" : displayDate(item.date_filed)}</b></div>
              <div><span>Designation:</span><b>{isBulkPreview ? "Multiple - see included drafts" : item.designation}</b></div>
              <div><span>Department:</span><b>{isBulkPreview ? "Multiple - see included drafts" : item.department_name}</b></div>
              <div className="print-cost-center"><span>Cost Center:</span><b>{isBulkPreview ? "Multiple - see included drafts" : item.cost_center}</b></div>
            </div>

            {isBulkPreview && <p className="print-record-summary">
              Included drafts: {items.map((record) => `${record.reference_no} (${record.employee_name})`).join("; ")}
            </p>}

            <table className="print-expenses">
              <colgroup>
                {[9, 11, 9, 17, 8, 8, 10, 10, 8, 5, 5].map((width, index) => (
                  <col key={index} style={{ width: `${width}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th rowSpan="2">Date</th>
                  <th rowSpan="2">Company / Client</th>
                  <th rowSpan="2">Purpose</th>
                  <th rowSpan="2">Particulars</th>
                  <th colSpan="2">Transportation</th>
                  <th rowSpan="2">Amount</th>
                  <th rowSpan="2">Expense Type</th>
                  <th rowSpan="2">Remarks</th>
                  <th colSpan="2">Receipt Attached</th>
                </tr>
                <tr><th>From</th><th>To</th><th>Yes</th><th>No</th></tr>
              </thead>
              <tbody>
                {allExpenses.map((expense) => (
                  <tr key={expense.id}>
                    <td>{displayDate(expense.date)}</td>
                    <td>{expense.company_client}</td>
                    <td>{expense.purpose}</td>
                    <td>{expense.particulars}</td>
                    <td>{expense.transportation_from}</td>
                    <td>{expense.transportation_to}</td>
                    <td className="print-amount">₱{displayAmount(expense.amount)}</td>
                    <td>{expense.expense_type_name}</td>
                    <td>{expense.remarks}</td>
                    <td className="print-check-cell"><span className={`print-checkbox${expense.receipt_attached ? " is-checked" : ""}`} /></td>
                    <td className="print-check-cell"><span className={`print-checkbox${expense.receipt_attached ? "" : " is-checked"}`} /></td>
                  </tr>
                ))}
                {!allExpenses.length && <tr><td colSpan="11">No expense items recorded.</td></tr>}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan="6">TOTAL EXPENSE:</th>
                  <th className="print-amount">₱{displayAmount(totals.expenses)}</th>
                  <th colSpan="4" />
                </tr>
                <tr>
                  <th colSpan="2">AMOUNT IN WORDS TOTAL EXPENSE:</th>
                  <td colSpan="9">{expensesInWords}</td>
                </tr>
              </tfoot>
            </table>

            <section className="print-breakdown">
              <h2>BREAKDOWN:</h2>
              <div><b>DISBURSEMENT DATE:</b><span>{isBulkPreview ? "Multiple - see draft details" : displayDate(item.disbursement_date, "long")}</span></div>
              <div><b>DISBURSED AMOUNT:</b><span>₱{displayAmount(totals.disbursed)}</span></div>
              <div><b>LESS: TOTAL EXPENSE:</b><span>₱{displayAmount(totals.expenses)}</span></div>
              <div><b>AMOUNT RETURNED:</b><span>₱{displayAmount(totals.returned)}</span></div>
              <div><b>AMOUNT TO BE REIMBURSED:</b><span>₱{displayAmount(totals.reimbursed)}</span></div>
            </section>
            <div className="print-settlement-words">
              <b>{isBulkPreview ? "COMBINED SETTLEMENT AMOUNT IN WORDS:" : <>AMOUNT IN WORDS:<br />(TOTAL RETURNED/REIMBURSED)</>}</b>
              <span>{settlementInWords}</span>
            </div>

            <section className="print-approvals">
              {approvalSections.map(([section, title]) => {
                const approval = latestApproval(approvals, section);
                const prepared = section === "prepared";
                const preparedName = isBulkPreview ? "Multiple employees" : item.employee_name;
                const preparedDesignation = isBulkPreview ? "See draft details" : item.designation;
                const preparedDate = isBulkPreview ? "" : displayDate(item.date_filed, "long");
                return (
                  <div className="print-signature" key={section}>
                    <strong>{title}:</strong>
                    <div className="print-signature-space" />
                    <div>{approval?.printed_name || (prepared ? preparedName : "")}</div>
                    <div>{approval?.designation || (prepared ? preparedDesignation : "Signature over Printed Name / Designation")}</div>
                    <small>Date: {displayDate(approval?.date_signed, "long") || (prepared ? preparedDate : "")}</small>
                  </div>
                );
              })}
            </section>
            <div className="print-required-footer">REQUIRED ATTACHMENT</div>
          </section>

          <section className="print-page print-attachments">
            <h2>REQUIRED ATTACHMENT</h2>
            <ol>
              {attachmentLabels.map((label) => <li key={label}>{label}</li>)}
            </ol>
          </section>
        </article>
      </div>
    </div>
  );
}
