import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import Icon from "@/components/Icon";
import "./common.css";

const TONES = ["acc", "bl", "or", "ok"];

// One planned feature as a preview card: icon tile, title and a sentence. No numbers.
function FeatureCard({ point, index }) {
  const tone = point.tone || TONES[index % TONES.length];
  return (
    <li className="wk-soon-item">
      <div className="wk-soon-item-hd">
        <b>{point.title}</b>
        <span className={`wk-tile wk-tile--${tone}`} aria-hidden="true">
          <Icon name={point.icon} />
        </span>
      </div>
      <p>{point.text}</p>
    </li>
  );
}

// An honest page for a feature that has no backend yet: what it will do, no fake numbers.
// points: [{ icon, title, text, tone? }]; crumbs: optional PageHeader crumbs;
// link: optional { href, label } to where related data lives today.
export default function ComingSoon({
  title, sub, crumbs, icon, points, link,
}) {
  return (
    <div className="wk-app">
      <div className="wk-main">
        <PageHeader title={title} sub={sub} crumbs={crumbs}>
          <span className="wk-pill wk-pill--accent">Coming soon</span>
        </PageHeader>
        <section className="wk-card wk-soon" aria-labelledby="coming-soon-title">
          <div className="wk-soon-hd">
            <span className="wk-tile wk-tile--lg wk-tile--acc" aria-hidden="true">
              <Icon name={icon} size={22} />
            </span>
            <div className="wk-soon-intro">
              <h2 className="wk-soon-title" id="coming-soon-title">
                {"We are building "}
                <span className="wk-hl">{title}</span>
              </h2>
              <p>
                Nothing is recorded here yet, so there are no numbers to show. This is what it will
                do:
              </p>
            </div>
            {link && (
              <Link href={link.href} className="wk-btn wk-btn--secondary">{link.label}</Link>
            )}
          </div>
          <ul className="wk-soon-grid">
            {points.map((point, i) => <FeatureCard key={point.title} point={point} index={i} />)}
          </ul>
        </section>
      </div>
    </div>
  );
}
