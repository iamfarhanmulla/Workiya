import Link from "next/link";
import Icon from "@/components/Icon";
import dayTimeline from "./dayTimeline";
import { firstName, lowerWord } from "./dayCardModel";

function Timeline({ steps }) {
  return (
    <ol className="wk-rd-tl">
      {steps.map((s) => (
        <li key={s.key} className={s.done ? "is-done" : "is-wait"}>
          <span className="wk-rd-tl-dot" aria-hidden="true">
            <Icon name={s.done ? "check" : "hourglass_top"} size={13} />
          </span>
          <div>
            <b>{s.title}</b>
            {s.sub && <small>{s.sub}</small>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Head({
  day, reviewer, words, approved,
}) {
  const who = reviewer || "Your manager";
  return (
    <div className="wk-rd-sent-hd">
      <span className="wk-rd-sent-icon" aria-hidden="true">
        <Icon name={approved ? "verified" : "task_alt"} size={30} />
      </span>
      <h3 className="wk-rd-h3">{`${words.singular} ${approved ? "approved" : "sent"}`}</h3>
      {!approved && <p className="wk-rd-muted">{`${who} will review it`}</p>}
      {!approved && day.canEdit && (
        <Link href={`/dashboard/daily-reports/end?id=${day.id}`} className="wk-lnk">
          <Icon name="edit" size={15} />
          {`Edit until ${firstName(reviewer) || "your manager"} reviews it`}
        </Link>
      )}
    </div>
  );
}

// A sent day (waiting for review, or approved): a clear status and what happened today.
export default function SentDay({
  day, reviewer, labels, words,
}) {
  const approved = day.status === "APPROVED";
  return (
    <div className="wk-rd-body">
      <Head day={day} reviewer={reviewer} words={words} approved={approved} />
      <Timeline steps={dayTimeline(day, reviewer, labels)} />
      <Link href={`/dashboard/daily-reports/${day.id}`} className="wk-lnk wk-rd-open">
        {`Open ${lowerWord(words.singular)}`}
        <Icon name="arrow_forward" size={15} />
      </Link>
    </div>
  );
}
