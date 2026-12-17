"use client";

import Icon from "@/components/Icon";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import ActivityTimeline from "./ActivityTimeline";
import ModulesCard from "./ModulesCard";
import { CHECKLIST_TEXT, doneCount } from "./checklist";

const RECENT = 5;

function Checklist({ steps }) {
  return (
    <section className="wk-card" aria-labelledby="checklist-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="checklist-title">Setup checklist</h2>
          <p className="wk-card-sub">{`${doneCount(steps)} of ${steps.length} done`}</p>
        </div>
      </div>
      <ul className="wk-checklist">
        {steps.map((step) => {
          const [title, hint] = CHECKLIST_TEXT[step.key] || [step.key, ""];
          return (
            <li key={step.key} className={step.done ? "is-done" : ""}>
              <Icon name={step.done ? "check_circle" : "radio_button_unchecked"} />
              <span>
                <b>{title}</b>
                <small>{hint}</small>
              </span>
              <span className="wk-sr">{step.done ? "Done" : "Not done yet"}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RecentBody({ activity }) {
  if (!activity.first && activity.error) {
    return <LoadError what="the activity" detail={` ${activity.error}`} />;
  }
  if (!activity.first) return <SkeletonRows rows={4} />;
  const items = activity.first.items.slice(0, RECENT);
  if (items.length === 0) return <p className="wk-muted">Nothing recorded yet.</p>;
  return <ActivityTimeline items={items} />;
}

function RecentActivity({ activity, onMore }) {
  return (
    <section className="wk-card" aria-labelledby="recent-activity-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="recent-activity-title">Recent activity</h2>
          <p className="wk-card-sub">The latest changes in this company</p>
        </div>
        <button type="button" className="wk-link-btn wk-lnk" onClick={onMore}>
          All activity
          <Icon name="arrow_forward" size={16} />
        </button>
      </div>
      <div className="wk-card-bd">
        <RecentBody activity={activity} />
      </div>
    </section>
  );
}

// Modules with their switches, recent activity and the setup checklist.
// onTab(key): open another tab of the company page.
export default function OverviewTab({
  page, modules, activity, onTab,
}) {
  return (
    <>
      <div className="wk-co-grid">
        <ModulesCard modules={modules} onMore={() => onTab("access")} />
        <RecentActivity activity={activity} onMore={() => onTab("activity")} />
      </div>
      <Checklist steps={page.checklist} />
    </>
  );
}
