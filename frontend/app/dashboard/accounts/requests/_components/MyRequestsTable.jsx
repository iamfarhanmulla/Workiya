"use client";

import {
  RequestStatus, RequestTag, sourceLine, WhatLine,
} from "@/components/clientChanges/RequestBits";
import { answerLine, sentText } from "@/lib/clientChanges";

function StatusCell({ request }) {
  const answer = answerLine(request);
  return (
    <>
      <RequestStatus status={request.status} />
      {answer && (
        <div className="wk-cc-answer">
          {answer}
          {request.decisionNote && (
            <>
              {": "}
              <q>{request.decisionNote}</q>
            </>
          )}
        </div>
      )}
    </>
  );
}

function Row({ request, areaWord, onWithdraw }) {
  const how = sourceLine(request);
  return (
    <tr>
      <td><RequestTag type={request.type} /></td>
      <td><span className="wk-person-name">{request.client.name}</span></td>
      <td>
        <WhatLine request={request} areaWord={areaWord} />
        {how && <div className="wk-muted wk-cc-answer">{how}</div>}
      </td>
      <td>{sentText(request.sentAt)}</td>
      <td><StatusCell request={request} /></td>
      <td className="col-actions">
        {request.status === "PENDING" && (
          <button
            type="button"
            className="wk-btn wk-btn--ghost wk-btn--sm"
            onClick={() => onWithdraw(request)}
          >
            Withdraw
            <span className="wk-sr">{` request for ${request.client.name}`}</span>
          </button>
        )}
      </td>
    </tr>
  );
}

// The person's requests, newest first: what was asked, when, and the answer.
// singular: the company's word for one client (the column head).
export default function MyRequestsTable({
  items, singular, areaWord, onWithdraw,
}) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table wk-cc-table">
        <thead>
          <tr>
            {["Request", singular, "What", "Sent", "Status"].map((h) => (
              <th key={h} scope="col">{h}</th>
            ))}
            <th scope="col" className="col-actions"><span className="wk-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <Row key={r.id} request={r} areaWord={areaWord} onWithdraw={onWithdraw} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
