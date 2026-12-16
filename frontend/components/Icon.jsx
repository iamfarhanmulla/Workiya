import { FALLBACK_ICON, ICONS } from "@/components/iconMap";

// One icon from the Tabler set. name: a Material Symbols name the app already uses
// ("task_alt", "group"...) or a v2 shell name ("dashboard", "palette"); see iconMap.js.
// Decorative (aria-hidden) unless a label is given, which makes it an image with that name.
export default function Icon({
  name, size = 18, stroke = 2, className = "", label,
}) {
  const Svg = ICONS[name] || FALLBACK_ICON;
  const cls = `wk-icon${className ? ` ${className}` : ""}`;
  if (label) {
    return <Svg size={size} stroke={stroke} className={cls} role="img" aria-label={label} />;
  }
  return <Svg size={size} stroke={stroke} className={cls} aria-hidden="true" focusable="false" />;
}
