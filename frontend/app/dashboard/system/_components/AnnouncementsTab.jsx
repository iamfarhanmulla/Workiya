"use client";

import { useState } from "react";
import { ConfirmModal } from "@/components/ConfirmModal";
import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import RowButton from "@/components/RowButton";
import useLoad from "@/hooks/useLoad";
import { getErrorMessage } from "@/lib/apiClient";
import { fmtDate } from "@/lib/format";
import {
  LEVELS, announcementState, audienceText, deleteAnnouncement, listAnnouncements,
} from "@/lib/system";
import AnnouncementModal from "./AnnouncementModal";

const STATE_TONES = Object.freeze({
  Live: "completed", Scheduled: "primary", Ended: "cancelled", Paused: "pending",
});

function dates(a) {
  if (!a.startsAt && !a.endsAt) return "No end date";
  return [a.startsAt && `from ${fmtDate(a.startsAt)}`, a.endsAt && `until ${fmtDate(a.endsAt)}`]
    .filter(Boolean).join(" ");
}

function Row({
  a, companies, onEdit, onDelete,
}) {
  const level = LEVELS[a.level] || LEVELS.INFO;
  const state = announcementState(a);
  return (
    <li className="wk-announcement-row">
      <span className={`wk-attention-icon wk-level--${level.tone}`} aria-hidden="true">
        <span className="material-symbols-outlined">{level.icon}</span>
      </span>
      <span className="wk-attention-main">
        <b>{a.title}</b>
        {` · ${audienceText(a, companies)}`}
        <small>{`${a.body} · ${dates(a)} · closed by ${a.dismissals}`}</small>
      </span>
      <span className={`wk-pill wk-pill--${STATE_TONES[state]}`}>{state}</span>
      <div className="wk-row-actions">
        <RowButton icon="edit" label="Edit" onClick={() => onEdit(a)} />
        <RowButton icon="delete" label="Delete" danger onClick={() => onDelete(a)} />
      </div>
    </li>
  );
}

function Rows({
  items, companies, onEdit, onDelete,
}) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon="campaign"
        title="No announcements"
        text="Tell companies about maintenance, new features or changes."
      />
    );
  }
  return (
    <ul className="wk-attention">
      {items.map((a) => (
        <Row key={a.id} a={a} companies={companies} onEdit={onEdit} onDelete={onDelete} />
      ))}
    </ul>
  );
}

// The announcement waiting for "Delete?", and deleting it.
function useDelete(notify, reload) {
  const [deleting, setDeleting] = useState(null);
  const confirm = async () => {
    try {
      await deleteAnnouncement(deleting.id);
      notify("Announcement deleted.", "success");
      reload();
    } catch (err) {
      notify(getErrorMessage(err, "Could not delete the announcement."), "error");
    } finally {
      setDeleting(null);
    }
  };
  return [deleting, setDeleting, confirm];
}

// Announcements: write a banner for chosen companies and roles; edit, pause or delete it.
export default function AnnouncementsTab({ companies, notify }) {
  const list = useLoad(listAnnouncements, "announcements", "Could not load the announcements.");
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting, confirmDelete] = useDelete(notify, list.reload);
  if (list.error) {
    return <LoadError what="the announcements" detail={` ${list.error}`} onRetry={list.reload} />;
  }
  if (!list.data) return <SkeletonRows rows={3} />;
  return (
    <section className="wk-card" aria-label="Announcements">
      <div className="wk-card-hd">
        <span className="wk-card-sub">Banners in the app for the people you choose</span>
        <button
          type="button"
          className="wk-btn wk-btn--primary wk-btn--sm"
          onClick={() => setEditing({})}
        >
          <span className="material-symbols-outlined" aria-hidden="true">add</span>
          New announcement
        </button>
      </div>
      <Rows items={list.data} companies={companies} onEdit={setEditing} onDelete={setDeleting} />
      {editing && (
        <AnnouncementModal
          announcement={editing.id ? editing : null}
          companies={companies}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null);
            notify(message, "success");
            list.reload();
          }}
        />
      )}
      <ConfirmModal
        open={!!deleting}
        title="Delete this announcement?"
        message="It disappears for everyone straight away."
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}
