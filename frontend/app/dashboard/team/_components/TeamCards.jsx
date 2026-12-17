"use client";

import Icon from "@/components/Icon";
import { EmptyState } from "@/components/DataStates";
import { initialsOf, metaOf, titleOf } from "./personMeta";
import { teamsOf } from "./treeModel";

const TONES = ["acc", "or", "bl", "gr"];
const FACES = 5;

const firstName = (name) => name.split(" ")[0];

// Avatars of the direct reports (first few, then "+N"). Names stay readable for screen
// readers and as a tooltip.
function Members({ members }) {
  const extra = members.length - FACES;
  return (
    <span className="wk-avatars">
      {members.slice(0, FACES).map((m) => (
        <span
          key={m.id}
          className={`wk-avatar wk-avatar--sm${m.isActive ? "" : " wk-avatar--slate"}`}
          title={m.name}
        >
          <span aria-hidden="true">{initialsOf(m.name)}</span>
          <span className="wk-sr">{m.name}</span>
        </span>
      ))}
      {extra > 0 && (
        <span className="wk-avatar wk-avatar--sm wk-avatar--slate">{`+${extra}`}</span>
      )}
    </span>
  );
}

function TeamCard({
  lead, members, tone, t,
}) {
  const role = titleOf(lead) || "Manager";
  const meta = metaOf(lead, t);
  return (
    <article className="wk-card wk-team-card" aria-labelledby={`team-${lead.id}`}>
      <div className="wk-team-top">
        <span className={`wk-tile wk-tile--${tone}`} aria-hidden="true">
          <Icon name="account_tree" />
        </span>
        {!lead.isActive && <span className="wk-pill wk-pill--neutral">Inactive lead</span>}
      </div>
      <h3 className="wk-team-name" id={`team-${lead.id}`}>{`${firstName(lead.name)}'s team`}</h3>
      <p className="wk-team-sub">
        {`${members.length} direct · ${lead.below} in total${meta ? ` · ${meta}` : ""}`}
      </p>
      <div className="wk-team-lead">
        <span className="wk-avatar" aria-hidden="true">{initialsOf(lead.name)}</span>
        <div className="wk-li-main">
          <b>{lead.name}</b>
          <small>{`${role} · team lead`}</small>
        </div>
      </div>
      <div className="wk-team-ft">
        <Members members={members} />
        <span className="wk-muted">
          {`${lead.below} ${lead.below === 1 ? "person" : "people"}`}
        </span>
      </div>
    </article>
  );
}

// One card per person who leads someone (top of the tree first). roots: buildTree();
// shown: the ids the filters keep.
export default function TeamCards({ roots, shown, t }) {
  const teams = teamsOf(roots, shown);
  if (teams.length === 0) {
    return (
      <section className="wk-card">
        <EmptyState
          icon="account_tree"
          title="No teams to show"
          text="Nobody here has people reporting to them. The org chart lists everyone."
        />
      </section>
    );
  }
  return (
    <div className="wk-team-grid">
      {teams.map(({ lead, members }, i) => (
        <TeamCard
          key={lead.id}
          lead={lead}
          members={members}
          tone={TONES[i % TONES.length]}
          t={t}
        />
      ))}
    </div>
  );
}
