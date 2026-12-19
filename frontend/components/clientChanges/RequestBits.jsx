"use client";

import Icon from "@/components/Icon";
import { pillClass } from "@/components/days/DayBits";
import {
  changeRows, listStatusPill, REQUEST_META, shortDate, STATUS_META, visitCount,
} from "@/lib/clientChanges";
import { KIND_META, metresText } from "@/lib/clientLocations";
import { Accuracy } from "@/components/clientLocations/GpsBar";

// Small pieces shared by My requests, Client changes and the Clients list.

// The request's type as a tinted tile and a word (New / Change / Remove; First tag / Move for
// a location, kind: its location.kind).
export function RequestTag({ type, kind }) {
  const meta = (type === "LOCATION" && KIND_META[kind]) || REQUEST_META[type] || REQUEST_META.NEW;
  return (
    <span className="wk-cc-req">
      <span className={`wk-tile wk-tile--${meta.tone}`} aria-hidden="true">
        <Icon name={meta.icon} size={15} />
      </span>
      {meta.label}
    </span>
  );
}

export function RequestStatus({ status }) {
  const meta = STATUS_META[status] || { label: status, tone: "neutral" };
  return <span className={pillClass(meta.tone)}>{meta.label}</span>;
}

// A waiting or rejected client on the Clients list; nothing for a listed one.
export function ListStatusPill({ account }) {
  const pill = listStatusPill(account);
  return pill ? <span className={pillClass(pill.tone)}>{pill.label}</span> : null;
}

function Change({ row }) {
  // Free-text fields: the new value only (the old one is in the review drawer).
  if (!["categoryId", "areaId", "clientTypeId"].includes(row.field)) {
    return `New ${row.label.toLowerCase()}: ${row.to}`;
  }
  return (
    <>
      {`${row.label} `}
      <s>{row.from}</s>
      <Icon name="arrow_forward" size={13} label="to" />
      {row.to}
    </>
  );
}

function EditWhat({ request, areaWord }) {
  const rows = changeRows(request.changes, areaWord);
  return rows.map((row, i) => (
    <span key={row.field}>
      {i > 0 && " · "}
      <Change row={row} />
    </span>
  ));
}

function removeWhat(request) {
  const { count, firstDate } = request.plannedVisits || {};
  const parts = [request.removalReason || "Remove"];
  if (request.duplicateOf?.name) parts[0] = `Duplicate of ${request.duplicateOf.name}`;
  if (count === 1) parts.push(`1 planned visit on ${shortDate(firstDate)}`);
  if (count > 1) parts.push(`${count} planned visits from ${shortDate(firstDate)}`);
  return parts.join(" · ");
}

function newWhat(request) {
  const { client } = request;
  return [client.clientTypeName, client.categoryName, client.areaName]
    .filter(Boolean).join(" · ") || "New";
}

// How the request came in, for new clients: "Added during a visit · 1 visit" / "From Clients".
export function sourceLine(request, visitWord = "visit") {
  if (request.type !== "NEW") return "";
  if (request.source === "VISIT") {
    return `Added during a visit · ${visitCount(request.visitCount || 0, visitWord)}`;
  }
  return "From Clients";
}

// A location request: the GPS accuracy, and for a move how far it moves.
function LocationWhat({ location }) {
  if (!location) return "Location";
  const weak = (location.checks || []).includes("WEAK_GPS");
  return (
    <>
      <Accuracy metres={location.accuracyM} weak={weak} />
      {location.kind === "MOVE" && location.distanceFromSavedM != null
        && ` · moves ${metresText(location.distanceFromSavedM)}`}
    </>
  );
}

// What is asked, in one line: the changed fields, the removal reason or the new client.
export function WhatLine({ request, areaWord = "Area" }) {
  let body = newWhat(request);
  if (request.type === "EDIT") body = <EditWhat request={request} areaWord={areaWord} />;
  if (request.type === "REMOVE") body = removeWhat(request);
  if (request.type === "LOCATION") body = <LocationWhat location={request.location} />;
  return <div className="wk-cc-what">{body}</div>;
}
