"use client";

import Icon from "@/components/Icon";
import { EmptyState, SkeletonRows } from "@/components/DataStates";
import useLoad from "@/hooks/useLoad";
import { translate } from "@/hooks/useTerminology";
import { listAuditLog, whenLabel } from "@/lib/auditLog";

const SHOWN = 7;

const loadRuns = () => listAuditLog({ page: 1, eventType: "NIGHTLY_JOB_RAN" });

// One line per run, from the audit entry the nightly job writes every night.
export function runLines(items = []) {
  const things = translate(null, "activity.plural").toLowerCase();
  return items.slice(0, SHOWN).map((item) => {
    const marked = item.newValue?.marked ?? 0;
    const companies = item.newValue?.companies ?? 0;
    return {
      id: item.id,
      when: whenLabel(item.performedAt),
      what: `${marked} ${things} marked missed`,
      where: companies === 1 ? "in 1 company" : `in ${companies} companies`,
    };
  });
}

function Runs({ lines }) {
  if (lines.length === 0) return <EmptyState icon="bedtime" title="No run recorded yet" />;
  return (
    <div className="wk-card-bd">
      {lines.map((line) => (
        <div key={line.id} className="wk-tl-e">
          <span className="wk-tile wk-tile--sm wk-tile--ok" aria-hidden="true">
            <Icon name="check" />
          </span>
          <div>
            <small>{line.when}</small>
            <b>{line.what}</b>
            <small>{line.where}</small>
          </div>
        </div>
      ))}
    </div>
  );
}

// Nightly job runs (prototype #nightTl): the last runs, newest first.
export default function NightlyRuns() {
  const runs = useLoad(loadRuns, "nightly-runs", "Could not load the nightly runs.");
  return (
    <section className="wk-card wk-ctl-card" aria-labelledby="nightly-runs-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="nightly-runs-title">Nightly job runs</h2>
          <p className="wk-card-sub">{`The last ${SHOWN} runs`}</p>
        </div>
      </div>
      {runs.error && <p className="wk-card-bd wk-muted">{runs.error}</p>}
      {!runs.error && (runs.data
        ? <Runs lines={runLines(runs.data.items)} />
        : <div className="wk-card-bd"><SkeletonRows rows={3} /></div>)}
    </section>
  );
}
