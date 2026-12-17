import { barHeights } from "@/components/Bars";

// Numbers for the weekly trend card, all worked out from GET /reports/trend
// ([{ weekStart, completed, missed }], oldest week first).

// The boxes above the bars: this week, the whole range and the busiest week.
export function trendTotals(weeks) {
  const completed = weeks.reduce((sum, w) => sum + w.completed, 0);
  const missed = weeks.reduce((sum, w) => sum + w.missed, 0);
  const best = weeks.reduce(
    (top, w) => (!top || w.completed > top.completed ? w : top),
    null,
  );
  return {
    thisWeek: weeks.length ? weeks[weeks.length - 1].completed : 0,
    completed,
    missed,
    best: best && best.completed > 0 ? best : null,
  };
}

// Bar heights in % of the tallest stack (completed + missed): [{ week, done, miss }].
// A week with nothing gets no bars at all rather than a stub.
export function trendColumns(weeks) {
  const stacks = barHeights(weeks.map((w) => w.completed + w.missed), 0);
  return weeks.map((week, i) => {
    const total = week.completed + week.missed;
    const share = (n) => (total > 0 ? (stacks[i] * n) / total : 0);
    return { week, done: share(week.completed), miss: share(week.missed) };
  });
}
