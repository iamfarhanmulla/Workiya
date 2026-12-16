import Link from "next/link";
import Icon from "@/components/Icon";

// A list card's title, one-line note and an optional link (prototype .ch + .lnk).
export default function CardHead({
  id, title, sub, href, linkLabel,
}) {
  return (
    <div className="wk-card-hd">
      <div>
        <h2 className="wk-card-title" id={id}>{title}</h2>
        {sub && <div className="wk-card-sub">{sub}</div>}
      </div>
      {href && (
        <Link href={href} className="wk-lnk">
          {linkLabel}
          <Icon name="arrow_forward" size={16} />
        </Link>
      )}
    </div>
  );
}
