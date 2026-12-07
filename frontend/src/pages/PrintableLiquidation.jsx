import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { attachmentTypes } from "../attachmentTypes";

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

function documentUrl(file) {
  if (!file) return "";
  if (/^https?:\/\//i.test(file)) return file;
  const apiUrl = import.meta.env.VITE_API_URL || "http://127.0.0.1:8001/api";
  const backendOrigin = new URL(apiUrl).origin;
  return new URL(file, `${backendOrigin}/`).href;
}

function documentExtension(document) {
  const name = document.original_name || document.file || "";
  const cleanName = String(name).split("?")[0].split("#")[0];
  const parts = cleanName.toLowerCase().split(".");
  return parts.length > 1 ? parts.pop() : "";
}

function documentLabel(document) {
  const type = attachmentTypes.find((item) => item.type === document.doc_type);
  return type?.label || document.doc_type || "Supporting document";
}

async function createPdfLoadingTask(url) {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs.getDocument({ url });
}

function PrintablePdfPage({ pdf, pageNumber, onRendered, onError }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask;

    async function renderPage() {
      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled || !canvasRef.current) return;
        const viewport = page.getViewport({ scale: 2 });
        const canvas = canvasRef.current;
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext("2d", { alpha: false });
        renderTask = page.render({ canvasContext: context, viewport });
        await renderTask.promise;
        if (!cancelled) onRendered(pageNumber);
      } catch (renderError) {
        if (!cancelled) onError(renderError);
      }
    }

    renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdf, pageNumber, onRendered, onError]);

  return <canvas ref={canvasRef} className="print-supporting-pdf-canvas" aria-label={`PDF page ${pageNumber}`} />;
}

function PrintablePdfAttachment({ url, originalName, statusKey, onStatusChange }) {
  const [pdf, setPdf] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const renderedPages = useRef(new Set());

  const onPageRendered = useCallback((pageNumber) => {
    renderedPages.current.add(pageNumber);
    if (renderedPages.current.size === pageCount) {
      setLoading(false);
      onStatusChange(statusKey, "ready");
    }
  }, [onStatusChange, pageCount, statusKey]);

  const onPageError = useCallback((renderError) => {
    setError(renderError.message || "PDF page could not be rendered.");
    setLoading(false);
    onStatusChange(statusKey, "error");
  }, [onStatusChange, statusKey]);

  useEffect(() => {
    let cancelled = false;
    let loadingTask;
    setPdf(null);
    setPageCount(0);
    renderedPages.current = new Set();
    setLoading(true);
    setError("");
    onStatusChange(statusKey, "loading");

    async function renderPdf() {
      try {
        const nextLoadingTask = await createPdfLoadingTask(url);
        if (cancelled) {
          nextLoadingTask.destroy();
          return;
        }
        loadingTask = nextLoadingTask;
        const loadedPdf = await loadingTask.promise;
        if (cancelled) return;
        setPdf(loadedPdf);
        setPageCount(loadedPdf.numPages);
      } catch (renderError) {
        if (cancelled) return;
        setError(renderError.message || "PDF preview could not be rendered.");
        setLoading(false);
        onStatusChange(statusKey, "error");
      }
    }

    renderPdf();
    return () => {
      cancelled = true;
      loadingTask?.destroy();
    };
  }, [url, statusKey, onStatusChange]);

  return (
    <div className="print-supporting-pdf-pages" aria-label={originalName || "Supporting PDF"}>
      {pdf && Array.from({ length: pageCount }, (_, index) => (
        <PrintablePdfPage
          key={index + 1}
          pdf={pdf}
          pageNumber={index + 1}
          onRendered={onPageRendered}
          onError={onPageError}
        />
      ))}
      {loading && <p className="print-supporting-fallback">Loading PDF pages for printing…</p>}
      {error && <div className="print-supporting-fallback">
        <p>Could not render this PDF for printing: {error}</p>
        <a href={url} target="_blank" rel="noreferrer">Open the original PDF</a>
      </div>}
    </div>
  );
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
  const attachedDocumentTypes = new Set(
    items.flatMap((record) => (record.documents || []).map((document) => document.doc_type))
  );
  const supportingDocuments = items.flatMap((record) =>
    (record.documents || []).map((document) => ({
      ...document,
      liquidation_reference: record.reference_no,
      employee_name: record.employee_name,
    }))
  );
  const pdfDocuments = supportingDocuments.filter((document) => documentExtension(document) === "pdf");
  const [pdfStates, setPdfStates] = useState({});
  const updatePdfStatus = useCallback((key, status) => {
    setPdfStates((current) => current[key] === status ? current : { ...current, [key]: status });
  }, []);
  const pendingPdfCount = pdfDocuments.filter((document) => pdfStates[document.id] !== "ready" && pdfStates[document.id] !== "error").length;

  useEffect(() => {
    document.body.classList.add("liquidation-preview-open");
    const finish = () => document.body.classList.remove("printing-liquidation");
    window.addEventListener("afterprint", finish);
    return () => {
      document.body.classList.remove("liquidation-preview-open");
      document.body.classList.remove("printing-liquidation");
      window.removeEventListener("afterprint", finish);
    };
  }, []);

  function printDocument() {
    document.body.classList.add("printing-liquidation");
    window.print();
  }

  return createPortal(
    <div className="preview-overlay" role="dialog" aria-modal="true" aria-label={isBulkPreview ? "Consolidated draft liquidation preview" : "Liquidation form preview"}>
      <div className="preview-toolbar no-print">
        <strong>{isBulkPreview ? `Consolidated liquidation preview (${items.length} drafts)` : "Liquidation form preview"}</strong>
        <div className="d-flex gap-2">
          <button type="button" className="btn btn-outline-secondary" onClick={onClose}>Close preview</button>
          <button type="button" className="btn btn-success" onClick={printDocument} disabled={pendingPdfCount > 0}>
            {pendingPdfCount ? "Preparing supporting PDFs…" : "Print / Save as PDF"}
          </button>
        </div>
      </div>
      <div className="preview-scroll">
        <article className="print-document">
          <section className="print-page">
            <header className="print-company-header">
              <div className="print-brand">
                <img src="/maptech-logo.png" alt="Maptech Information Solutions Inc." />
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
                const printedName = approval?.printed_name || (prepared ? preparedName : "");
                const designation = approval?.designation || (prepared ? preparedDesignation : "");
                return (
                  <div className="print-signature" key={section}>
                    <strong>{title}:</strong>
                    <div className="print-signature-space" />
                    <div className="print-signature-name">{[printedName, designation].filter(Boolean).join(" / ")}</div>
                    <div className="print-signature-designation">Signature over Printed Name / Designation</div>
                    <small>Date: {displayDate(approval?.date_signed, "long")}</small>
                  </div>
                );
              })}
            </section>
            <div className="print-required-footer">REQUIRED ATTACHMENT</div>
          </section>

          <section className="print-page print-attachments">
            <div className="print-attachment-box">
              {attachmentTypes.map(({ type, label }, index) => (
                <div className="print-attachment-row" key={type}>
                  <span className="print-attachment-check">
                    <span className={`print-checkbox${attachedDocumentTypes.has(type) ? " is-checked" : ""}`} aria-hidden="true" />
                  </span>
                  <span>{index + 1}. {label}</span>
                </div>
              ))}
            </div>
          </section>

          {supportingDocuments.map((document, index) => {
            const url = documentUrl(document.file);
            const extension = documentExtension(document);
            const isImage = ["jpg", "jpeg", "png"].includes(extension);
            const isPdf = extension === "pdf";
            return (
              <section className="print-page print-supporting-document" key={`${document.id}-${index}`}>
                <header className="print-supporting-header">
                  <h2>SUPPORTING DOCUMENT {index + 1}</h2>
                  <div>{documentLabel(document)}</div>
                  <small>{document.liquidation_reference} · {document.employee_name}</small>
                </header>
                {isImage && url && (
                  <div className="print-supporting-image">
                    <img src={url} alt={document.original_name || documentLabel(document)} />
                  </div>
                )}
                {isPdf && url && (
                  <PrintablePdfAttachment
                    url={url}
                    originalName={document.original_name || "Supporting PDF"}
                    statusKey={document.id}
                    onStatusChange={updatePdfStatus}
                  />
                )}
                {!isImage && !isPdf && (
                  <div className="print-supporting-fallback">
                    <strong>{document.original_name || "Supporting document"}</strong>
                    <p>Office document attachment ({extension.toUpperCase() || "FILE"})</p>
                    <p>Open the original file from Supporting Documents after printing this checklist.</p>
                  </div>
                )}
              </section>
            );
          })}
        </article>
      </div>
    </div>,
    document.body
  );
}
