import Link from "next/link";
import LoginForm from "@/components/LoginForm";
import AuthShell from "@/components/marketing/AuthShell";

export const metadata = { title: "WorKiya Sign in" };

const HELP = (
  <>
    No account yet? Ask your company admin to invite you, or
    {" "}
    <Link className="link" href="/#contact">book a demo</Link>
    .
  </>
);

export default function LoginPage() {
  return (
    <AuthShell
      badge="Sign in"
      title={<>Welcome <span className="hl">back</span></>}
      sub="Sign in with your company code to plan, check in and review visits."
      help={HELP}
    >
      <LoginForm />
    </AuthShell>
  );
}
