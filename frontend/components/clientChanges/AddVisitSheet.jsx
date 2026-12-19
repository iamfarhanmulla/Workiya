"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import FormError from "@/components/FormError";
import { SkeletonRows } from "@/components/DataStates";
import { useTerminology } from "@/hooks/useTerminology";
import { addVisit } from "@/lib/clientChanges";
import Drawer from "./Drawer";
import QuickClientForm from "./QuickClientForm";
import useClientSearch from "./useClientSearch";
import useSend from "./useSend";

function Results({ items, onPick, busy }) {
  return (
    <ul className="wk-cc-results">
      {items.map((a) => (
        <li key={a.id}>
          <button type="button" className="wk-cc-result" disabled={busy} onClick={() => onPick(a)}>
            <span>
              {a.name}
              <small>{[a.categoryName, a.areaName].filter(Boolean).join(" · ") || " "}</small>
            </span>
            <Icon name="chevron_right" size={16} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function NothingFound({
  text, singular, canAdd, onAdd,
}) {
  return (
    <div className="wk-cc-empty">
      <Icon name="person_search" size={30} />
      <b>{`No ${singular.toLowerCase()} called "${text}"`}</b>
      <span>
        {canAdd
          ? "Check the spelling, or add them if they are new. The visit is saved now and the new"
            + ` ${singular.toLowerCase()} goes for approval.`
          : "Check the spelling, or ask your manager to add them."}
      </span>
      {canAdd && (
        <button type="button" className="wk-btn wk-btn--primary" onClick={onAdd}>
          <Icon name="person_add" />
          {`Add "${text}" as a new ${singular.toLowerCase()}`}
        </button>
      )}
    </div>
  );
}

function SearchStep({
  text, setText, words, canAdd, onAdd, onStarted,
}) {
  const found = useClientSearch(text);
  const send = useSend("Could not add the visit.");
  const pick = async (account) => {
    const data = await send.run(() => addVisit(account.id));
    if (data) onStarted(data.activityId);
  };
  return (
    <>
      <div className="wk-input-wrap">
        <Icon name="search" />
        <input
          className="wk-input"
          type="search"
          aria-label={`Search your ${words.plural.toLowerCase()}`}
          placeholder={`Search your ${words.plural.toLowerCase()}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      <FormError message={send.error} />
      {found.loading && <SkeletonRows rows={3} />}
      {found.searched && found.items.length > 0 && (
        <Results items={found.items} onPick={pick} busy={send.busy} />
      )}
      {found.searched && found.items.length === 0 && (
        <NothingFound text={text.trim()} singular={words.singular} canAdd={canAdd} onAdd={onAdd} />
      )}
      {!text.trim() && <p className="wk-help">Type a name or phone number.</p>}
    </>
  );
}

// "Add a visit" (works on a phone, 390 px): search the person's own clients and start a visit
// to one, or add someone new with a short form (the visit starts and the new client waits for
// approval). ask: { add, rules, approver }; onStarted(activityId) opens the visit.
export default function AddVisitSheet({ ask, onClose, onStarted }) {
  const { t } = useTerminology();
  const words = { singular: t("account.singular"), plural: t("account.plural") };
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  return (
    <Drawer
      title={adding ? `New ${words.singular.toLowerCase()}` : "Add a visit"}
      sub={adding ? null : "Today"}
      labelId="cc-visit-title"
      onClose={onClose}
    >
      {adding ? (
        <QuickClientForm
          name={text.trim()}
          rules={ask.rules}
          approver={ask.approver}
          onStarted={onStarted}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <SearchStep
          text={text}
          setText={setText}
          words={words}
          canAdd={ask.add}
          onAdd={() => setAdding(true)}
          onStarted={onStarted}
        />
      )}
    </Drawer>
  );
}
