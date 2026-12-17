"use client";

import Link from "next/link";
import HeroCard from "@/components/HeroCard";
import Icon from "@/components/Icon";
import StatTile from "@/components/StatTile";
import {
  changePill, fmt, heroBars, moneyShort,
} from "./platformStats";

// Icon tile tones (see StatTile). Kept out of the JSX props so the icon-name scan skips them.
const TILE = Object.freeze({
  calm: "acc", neutral: "gr", good: "ok", warn: "or", bad: "rd",
});

const monthName = (date) => date.toLocaleDateString("en-IN", { month: "long" });

function lastMonthName(now) {
  return monthName(new Date(now.getFullYear(), now.getMonth() - 1, 1));
}

// The dark headline card: completed visits this month against the same days of last month.
function VisitsHero({ totals, weekly, t }) {
  const now = new Date();
  const visits = t("activity.plural").toLowerCase();
  const compare = totals.visitsChange === null || totals.visitsChange === undefined
    ? `No completed ${visits} in the same days of ${lastMonthName(now)}`
    : `vs. ${fmt(totals.visitsLastMonth)} in the same days of ${lastMonthName(now)}`;
  return (
    <HeroCard
      className="wk-pd-hero"
      label={`${t("activity.plural")} completed`}
      period={`${monthName(now)} to date`}
      value={totals.visitsThisMonth}
      delta={changePill(totals.visitsChange)}
      compare={compare}
      bars={heroBars(weekly)}
      barsUnit={`${visits} completed`}
    />
  );
}

function companiesDelta(added) {
  if (!added) return undefined;
  return { value: `+${added}`, dir: "up", label: `${added} new this month` };
}

function RevenueTile({ revenue }) {
  const left = revenue.unpriced > 0 ? ` · ${revenue.unpriced} on a custom price left out` : "";
  return (
    <StatTile
      icon="currency_rupee"
      label="Estimated monthly revenue"
      value={moneyShort(revenue.amount, revenue.currency)}
      note={`Active users × plan price, ${revenue.companies} companies${left}`}
    />
  );
}

function EmailsTile({ failed }) {
  return (
    <StatTile
      icon="cancel_schedule_send"
      iconTone={failed > 0 ? TILE.bad : TILE.good}
      tone={failed > 0 ? "danger" : undefined}
      label="Emails failed"
      value={failed}
      note={failed > 0 ? "Invites or resets in the last 7 days" : "All sent in the last 7 days"}
    >
      {failed > 0 && (
        <Link className="wk-lnk wk-pd-tile-link" href="/dashboard/system">
          See System
          <Icon name="arrow_forward" size={16} />
        </Link>
      )}
    </StatTile>
  );
}

function PeopleTile({ totals }) {
  const share = totals.users > 0 ? Math.round((totals.activeUsers / totals.users) * 100) : 0;
  return (
    <StatTile icon="group" iconTone={TILE.neutral} label="People" value={fmt(totals.users)}>
      <span className="wk-stat-note">{`${fmt(totals.activeUsers)} active in the last 7 days`}</span>
      <div className="wk-meter" role="img" aria-label={`${share}% active in the last 7 days`}>
        <span style={{ width: `${share}%` }} />
      </div>
    </StatTile>
  );
}

// The top of the dashboard: the hero (two rows high) and the KPI cards beside it.
// attention: companies that need attention; revenue: estimatedRevenue() or null (card left out).
export default function PlatformKpis({
  overview, attention, revenue, t,
}) {
  const { totals, weekly } = overview;
  return (
    <div className="wk-pd-top">
      <VisitsHero totals={totals} weekly={weekly} t={t} />
      <StatTile
        icon="domain"
        label="Active companies"
        value={fmt(totals.activeCompanies)}
        delta={companiesDelta(totals.newCompanies)}
        note={`${totals.newCompanies} new this month · ${totals.inactiveCompanies} inactive`}
      />
      <PeopleTile totals={totals} />
      <StatTile
        icon="forward_to_inbox"
        iconTone={totals.expiredInvites > 0 ? TILE.warn : TILE.calm}
        label="Pending invites"
        value={fmt(totals.pendingInvites)}
        note={`${totals.expiredInvites} expired`}
      />
      <EmailsTile failed={totals.failedEmails} />
      <StatTile
        icon="warning"
        iconTone={attention > 0 ? TILE.warn : TILE.good}
        tone={attention > 0 ? "warning" : undefined}
        label="Need attention"
        value={attention}
        note={attention > 0 ? "companies · fix list below" : "All companies are fine"}
      />
      {revenue && <RevenueTile revenue={revenue} />}
    </div>
  );
}
