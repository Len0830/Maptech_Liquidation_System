export default function ActionConfirmDialog({
  title,
  message,
  summary,
  requiresRemarks = false,
  remarksLabel = "Reason",
  remarks = "",
  onRemarksChange,
  error = "",
  busy = false,
  confirmLabel = "Confirm",
  destructive = false,
  onCancel,
  onConfirm,
}) {
  return (
    <div className="app-dialog-backdrop">
      <section className="app-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="action-confirm-title">
        <form onSubmit={onConfirm}>
          <span className="eyebrow">CONFIRM ACTION</span>
          <h2 id="action-confirm-title">{title}</h2>
          <p className="app-confirm-message">{message}</p>
          {summary && <p className="app-confirm-summary">{summary}</p>}
          {requiresRemarks && <label className="app-confirm-remarks">
            <span>{remarksLabel}</span>
            <textarea
              className="form-control"
              rows="3"
              value={remarks}
              onChange={onRemarksChange}
              required
              autoFocus
            />
          </label>}
          {error && <p className="app-confirm-error" role="alert">{error}</p>}
          <div className="app-confirm-actions">
            <button type="button" className="btn btn-outline-secondary" disabled={busy} onClick={onCancel}>Cancel</button>
            <button type="submit" className={`btn ${destructive ? "btn-danger" : "btn-success"}`} disabled={busy || (requiresRemarks && !remarks.trim())} autoFocus={!requiresRemarks}>
              {busy ? "Working…" : confirmLabel}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
