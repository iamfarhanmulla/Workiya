import Link from "next/link";
import ForgotPasswordForm from "@/components/ForgotPasswordForm";
import AuthShell from "@/components/marketing/AuthShell";

export const metadata = { title: "WorKiya Reset password" };

const HELP = (
  <>
    Remembered it?
    {" "}
    <Link className="link" href="/login">Back to sign in</Link>
    . No email? Check spam, or ask your company admin to reset it.
  </>
);

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      badge="Reset password"
      title={<>Forgot your <span className="hl">password?</span></>}
      sub={"Enter your company code and username or email. We will email you a 6-digit code "
        + "to set a new password."}
      help={HELP}
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
