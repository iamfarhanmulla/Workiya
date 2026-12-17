"use client";

// A dashboard card (prototype .card + .ch): a titled region with an optional action and key.
export default function DashCard({
  id, title, sub, action, className = "", children,
}) {
  const cls = `wk-card wk-sd-card${className ? ` ${className}` : ""}`;
  return (
    <section className={cls} aria-labelledby={id}>
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id={id}>{title}</h2>
          {sub && <p className="wk-card-sub">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
