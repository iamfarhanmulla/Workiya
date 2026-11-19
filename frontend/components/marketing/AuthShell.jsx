import Link from "next/link";
import DotGrid from "@/components/marketing/DotGrid";
import {
  ArrowLeft, Bars, CameraOutline, Lock, Pin,
} from "@/components/marketing/icons";
import MapScene from "@/components/marketing/MapScene";
import ThemeToggle from "@/components/marketing/ThemeToggle";
import Wordmark from "@/components/marketing/Wordmark";

// The same night panel as the landing page's GPS card. Decorative, so hidden from screen readers.
function StoryPanel() {
  return (
    <aside className="aside" aria-hidden="true">
      <div className="pitch">
        <span className="badge dark"><i />Live field tracking</span>
        <h2>Every visit, <span className="hl">verified.</span></h2>
        <p>
          Plan the day, check in by GPS, report with photos and review it all in one place.
          Built for medical reps, sales teams and service engineers.
        </p>
      </div>
      <MapScene autoCount />
      <div className="trust">
        <span><Pin />GPS check-in</span>
        <span><CameraOutline />Photo proof</span>
        <span><Bars />Manager reports</span>
      </div>
    </aside>
  );
}

// Page frame of the sign-in and reset-password pages: top bar, a centred panel with a badge,
// heading and intro, then the form (children), an optional help line and the story panel.
export default function AuthShell({
  badge, title, sub, help = null, children,
}) {
  return (
    <div className="wkm wkm-login">
      <div className="page">
        <main className="main">
          <DotGrid />
          <div className="top">
            <Link className="home" href="/" aria-label="WorKiya home">
              <Wordmark size={30} animate />
            </Link>
            <Link className="back" href="/"><ArrowLeft /><span>Back to home</span></Link>
            <ThemeToggle />
          </div>

          <div className="center">
            <div className="panel">
              <span className="badge rise" style={{ "--i": 0 }}><i />{badge}</span>
              <h1 className="rise" style={{ "--i": 1 }}>{title}</h1>
              <p className="sub rise" style={{ "--i": 2 }}>{sub}</p>
              {children}
              {help && <p className="help rise" style={{ "--i": 7 }}>{help}</p>}
            </div>
          </div>

          <footer className="foot">
            <span>{`© ${new Date().getFullYear()} WorKiya`}</span>
            <span><Lock />Secured with TLS encryption</span>
          </footer>
        </main>
        <StoryPanel />
      </div>
    </div>
  );
}
