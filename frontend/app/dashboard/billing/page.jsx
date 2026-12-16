import ComingSoon from "@/components/ComingSoon";

export const metadata = { title: "Billing · Workiya" };

const POINTS = [
  {
    icon: "workspace_premium",
    title: "Your plan and seats",
    text: "Your current plan and how many seats are in use.",
  },
  {
    icon: "receipt_long",
    title: "Invoices",
    text: "Invoices with GST details, downloadable as PDF.",
  },
  {
    icon: "group_add",
    title: "Change your plan",
    text: "Upgrade, downgrade or add seats.",
  },
];

export default function BillingPage() {
  return (
    <ComingSoon
      title="Billing"
      sub="Your plan, seats and invoices"
      crumbs={[{ label: "Company settings" }, { label: "Billing & plan" }]}
      icon="credit_card"
      points={POINTS}
    />
  );
}
