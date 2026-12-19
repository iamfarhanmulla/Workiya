"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import PageHeader from "@/components/PageHeader";

function HeaderActions({
  plural, singular, canManage, canAdd, canImport, onImport, onAdd, onTransfer,
}) {
  return (
    <>
      {canImport && (
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onImport}>
          <Icon name="upload_file" />
          Import from Excel
        </button>
      )}
      {canManage && (
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onTransfer}>
          <Icon name="swap_horiz" />
          {`Transfer ${plural}`}
        </button>
      )}
      {canAdd && (
        <button type="button" className="wk-btn wk-btn--primary" onClick={onAdd}>
          <Icon name="add" />
          {`Add ${singular}`}
        </button>
      )}
    </>
  );
}

// "My requests" (with how many are waiting) and "Ask to add", for people who ask for changes.
// ask: useClientAsking(); onAskAdd opens the drawer.
function AskActions({ ask, singular, onAskAdd }) {
  return (
    <>
      <Link href="/dashboard/accounts/requests" className="wk-btn wk-btn--secondary">
        <Icon name="git-pull-request" />
        My requests
        {ask.myWaiting > 0 && (
          <span className="wk-count wk-count--primary">
            {ask.myWaiting}
            <span className="wk-sr"> waiting</span>
          </span>
        )}
      </Link>
      {ask.add && (
        <button type="button" className="wk-btn wk-btn--primary" onClick={onAskAdd}>
          <Icon name="add" />
          {`Ask to add a ${singular.toLowerCase()}`}
        </button>
      )}
    </>
  );
}

// Crumbs, title and the page actions. canManage: edit and transfer; canAdd: add (Role access
// may give one without the other); ask: the person asks for changes instead (useClientAsking).
export default function AccountsHeader(props) {
  const {
    plural, singular, canManage, canAdd, ask, onAskAdd,
  } = props;
  const asks = Boolean(ask?.showStatus);
  return (
    <PageHeader title={plural} crumbs={[{ label: "Field work" }, { label: plural }]}>
      {(canManage || canAdd || asks) ? (
        <>
          {asks && <AskActions ask={ask} singular={singular} onAskAdd={onAskAdd} />}
          {(canManage || canAdd) && <HeaderActions {...props} />}
        </>
      ) : null}
    </PageHeader>
  );
}
