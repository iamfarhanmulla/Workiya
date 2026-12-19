"use client";

import Icon from "@/components/Icon";
import Dropdown from "@/components/Dropdown";
import RowButton from "@/components/RowButton";
import { useTerminology } from "@/hooks/useTerminology";
import { canAskAbout } from "@/lib/clientChanges";

function MenuItem({
  icon, label, hint, danger, disabled, onClick,
}) {
  return (
    <button
      type="button"
      className={`wk-menu-item${danger ? " is-danger" : ""}`}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} />
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </button>
  );
}

// The row menu for people who ask for changes: open, ask to change, ask to remove.
// ask: { edit, remove, approver } from useClientAsking.
function AskMenu({ account, ask, handlers }) {
  const free = canAskAbout(account);
  const hint = free ? `Goes to ${ask.approver} for approval` : "A request is already waiting";
  return (
    <Dropdown
      align="end"
      triggerClassName="wk-btn wk-btn--ghost wk-btn--icon wk-btn--sm"
      triggerLabel={`More for ${account.name}`}
      triggerContent={<Icon name="more_horiz" />}
    >
      {(close) => {
        const pick = (fn) => () => {
          close();
          fn(account);
        };
        return (
          <div className="wk-cc-menu" role="group" aria-label={account.name}>
            <MenuItem icon="visibility" label="Open" onClick={pick(handlers.onView)} />
            {ask.edit && (
              <MenuItem
                icon="edit"
                label="Ask to change"
                hint={hint}
                disabled={!free}
                onClick={pick(handlers.onAskChange)}
              />
            )}
            {ask.remove && <hr />}
            {ask.remove && (
              <MenuItem
                icon="person_remove"
                label="Ask to remove"
                hint={free ? "Past visits stay in reports" : hint}
                danger
                disabled={!free}
                onClick={pick(handlers.onAskRemove)}
              />
            )}
          </div>
        );
      }}
    </Dropdown>
  );
}

// View is always available; edit, assign, toggle and delete only for staff. People who ask
// for changes get a menu instead (handlers.ask: useClientAsking()).
// handlers: { onView, onEdit, onAssign, onToggle, onDelete, onAskChange, onAskRemove, ask }.
export default function AccountActions({ account, canManage, handlers }) {
  const { ask } = handlers;
  const { t } = useTerminology();
  const {
    onView, onEdit, onAssign, onToggle, onDelete,
  } = handlers;
  if (!canManage && (ask?.edit || ask?.remove)) {
    return <AskMenu account={account} ask={ask} handlers={handlers} />;
  }
  return (
    <div className="wk-row-actions">
      <RowButton icon="visibility" label="View" onClick={() => onView(account)} />
      {canManage && (
        <>
          <RowButton icon="edit" label="Edit" onClick={() => onEdit(account)} />
          <RowButton
            icon="group_add"
            label={`Assign ${t("rep.plural")}`}
            onClick={() => onAssign(account)}
          />
          {onToggle && (
            <RowButton
              icon={account.isActive ? "toggle_on" : "toggle_off"}
              label={account.isActive ? "Deactivate" : "Activate"}
              onClick={() => onToggle(account)}
            />
          )}
          <RowButton icon="delete" label="Delete" danger onClick={() => onDelete(account)} />
        </>
      )}
    </div>
  );
}
