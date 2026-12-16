import AppShell from "@/components/shell/AppShell";
import { ThemeProvider } from "@/components/ThemeProvider";

export default function DashboardLayout({ children }) {
  return (
    <ThemeProvider>
      <AppShell>{children}</AppShell>
    </ThemeProvider>
  );
}
