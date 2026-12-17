"use client";

import Icon from "@/components/Icon";

// Form or dialog error: the banner is decoration, only the message is announced.
export default function FormError({ message }) {
  if (!message) return null;
  return (
    <div className="wk-banner wk-banner--danger">
      <Icon name="error" size={16} />
      <div role="alert">{message}</div>
    </div>
  );
}
