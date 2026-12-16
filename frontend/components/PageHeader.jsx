import Link from "next/link";
import Icon from "@/components/Icon";

function Crumbs({ items }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="wk-crumbs">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={c.label} className="wk-crumbs-item" aria-current={last ? "page" : undefined}>
              {i > 0 && <Icon name="chevron_right" size={14} />}
              {c.href && !last ? <Link href={c.href}>{c.label}</Link> : c.label}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// Page title (32px), one-line description and the page's main actions (right side).
// crumbs: optional [{ label, href? }] shown above the title.
export default function PageHeader({
  title, sub, crumbs, children,
}) {
  return (
    <div className="wk-page-hd">
      <div>
        {crumbs?.length > 0 && <Crumbs items={crumbs} />}
        <h1 className="wk-page-title">{title}</h1>
        {sub && <p className="wk-page-sub">{sub}</p>}
      </div>
      {children && <div className="wk-actions">{children}</div>}
    </div>
  );
}
