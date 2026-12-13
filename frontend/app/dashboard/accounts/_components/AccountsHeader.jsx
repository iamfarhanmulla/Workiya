"use client";

export default function AccountsHeader({
  singular, plural, canManage, canAdd, canImport, onImport, onAdd, onTransfer,
}) {
  // canManage: edit and transfer; canAdd: add (Role access may give one without the other).
  return (
    <div className="wk-page-hd">
      <div>
        <h1 className="wk-page-title">{plural}</h1>
        <p className="wk-page-sub">
          {canManage
            ? `Manage ${plural.toLowerCase()}, locations and rep coverage`
            : `${plural} assigned to you`}
        </p>
      </div>
      {(canManage || canAdd) && (
        <div className="wk-actions">
          {canImport && (
            <button type="button" className="wk-btn wk-btn--secondary" onClick={onImport}>
              <span className="material-symbols-outlined" aria-hidden="true">upload_file</span>
              Import from Excel
            </button>
          )}
          {canManage && (
            <button type="button" className="wk-btn wk-btn--secondary" onClick={onTransfer}>
              <span className="material-symbols-outlined" aria-hidden="true">swap_horiz</span>
              {`Transfer ${plural}`}
            </button>
          )}
          {canAdd && (
            <button type="button" className="wk-btn wk-btn--primary" onClick={onAdd}>
              <span className="material-symbols-outlined" aria-hidden="true">add</span>
              {`Add ${singular}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
