"use client";

import {
  useCallback, useEffect, useId, useRef, useState,
} from "react";
import Icon from "@/components/Icon";
import { useTheme } from "@/components/ThemeProvider";

const ACCENT_OPTIONS = [
  { value: "lime", label: "Lime" },
  { value: "teal", label: "Teal" },
  { value: "indigo", label: "Indigo" },
];
const MODE_OPTIONS = [
  { value: "light", label: "Light", icon: "light_mode" },
  { value: "dark", label: "Dark", icon: "dark_mode" },
];
const SIDEBAR_OPTIONS = [
  { value: "expanded", label: "Expanded", icon: "sidebar-expand" },
  { value: "collapsed", label: "Collapsed", icon: "sidebar-collapse" },
];

// One setting: a labelled group of buttons where exactly one is pressed.
function Choice({
  title, options, value, onPick, columns = 2,
}) {
  const titleId = useId();
  return (
    <section className="wk-ts-sec">
      <h3 id={titleId} className="wk-ts-sec-title">{title}</h3>
      <div role="group" aria-labelledby={titleId} className={`wk-ts-grid wk-ts-grid--${columns}`}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            className="wk-ts-opt"
            aria-pressed={value === o.value}
            onClick={(e) => onPick(o.value, e.currentTarget)}
          >
            {o.icon
              ? <Icon name={o.icon} />
              : <span className={`wk-ts-dot wk-ts-dot--${o.value}`} aria-hidden="true" />}
            {o.label}
          </button>
        ))}
      </div>
    </section>
  );
}

function Panel({
  id, titleId, closeRef, onClose,
}) {
  const {
    theme, accent, sidebar, setTheme, setAccent, setSidebar,
  } = useTheme();
  return (
    <div id={id} className="wk-app wk-ts-panel" role="dialog" aria-labelledby={titleId}>
      <div className="wk-ts-hd">
        <div>
          <h2 id={titleId} className="wk-ts-title">Theme settings</h2>
          <p className="wk-ts-sub">Saved on this device.</p>
        </div>
        <button
          ref={closeRef}
          type="button"
          className="wk-btn wk-btn--ghost wk-btn--icon wk-btn--sm"
          aria-label="Close theme settings"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </div>
      <Choice
        title="Accent"
        options={ACCENT_OPTIONS}
        value={accent}
        onPick={setAccent}
        columns={3}
      />
      <Choice title="Mode" options={MODE_OPTIONS} value={theme} onPick={setTheme} />
      <Choice title="Sidebar" options={SIDEBAR_OPTIONS} value={sidebar} onPick={setSidebar} />
    </div>
  );
}

// Closes on Escape or a press outside the panel and the button; focus goes back to the button.
function useDrawer() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const closeRef = useRef(null);
  const close = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();
    const onPointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    // Skipped when a dialog above already handled it; marked handled so the drawer stays.
    const onKeyDown = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      close();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);
  return {
    open, setOpen, close, rootRef, buttonRef, closeRef,
  };
}

// The floating tab on the right edge and its "Theme settings" drawer: accent, light/dark
// mode and the sidebar's collapsed state (all from ThemeProvider).
export default function ThemeSettings() {
  const {
    open, setOpen, close, rootRef, buttonRef, closeRef,
  } = useDrawer();
  const panelId = useId();
  const titleId = useId();
  return (
    <div ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="wk-ts-fab"
        aria-label="Theme settings"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title="Theme settings"
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="palette" />
      </button>
      {open && <Panel id={panelId} titleId={titleId} closeRef={closeRef} onClose={close} />}
    </div>
  );
}
