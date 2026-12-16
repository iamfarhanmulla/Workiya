"use client";

import Icon from "@/components/Icon";
import healthCards, { STATE_TONES } from "./healthLook";

function HealthCard({ card }) {
  const tones = STATE_TONES[card.state] || STATE_TONES.OK;
  return (
    <div className="wk-card wk-stat wk-ctl-health" aria-label={card.title} role="group">
      <span className="wk-stat-label">{card.title}</span>
      <span className={`wk-tile wk-tile--${tones.tile}`} aria-hidden="true">
        <Icon name={card.icon} />
      </span>
      <span className="wk-stat-value">
        {card.value}
        {card.unit && <small>{card.unit}</small>}
      </span>
      <span className={`wk-pill wk-pill--${tones.pill}`}>{card.status}</span>
      <span className="wk-stat-note">{card.text}</span>
    </div>
  );
}

// API, database, emails and the nightly job: a KPI card each with an icon tile and a status pill.
export default function HealthCards({ health }) {
  return (
    <div className="wk-kpis wk-ctl-kpis">
      {healthCards(health).map((card) => <HealthCard key={card.key} card={card} />)}
    </div>
  );
}
