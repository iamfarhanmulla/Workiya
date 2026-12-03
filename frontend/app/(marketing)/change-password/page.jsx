import ChangePasswordForm from "@/components/ChangePasswordForm";
import AuthShell from "@/components/marketing/AuthShell";

export const metadata = { title: "WorKiya Choose your password" };

export default function ChangePasswordPage() {
  return (
    <AuthShell
      badge="Account security"
      title={<>Choose your own <span className="hl">password</span></>}
      sub="Your admin set a temporary password for you. Pick a new one that only you know."
    >
      <ChangePasswordForm />
    </AuthShell>
  );
}
