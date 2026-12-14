import TopNav from "@/components/TopNav";
import ViewAsBanner from "@/components/ViewAsBanner";
import AnnouncementBanner from "@/components/AnnouncementBanner";
import { ThemeProvider } from "@/components/ThemeProvider";

export default function DashboardLayout({ children }) {
  return (
    <ThemeProvider>
      <div className="wk-shell">
        <ViewAsBanner />
        <TopNav />
        <main className="wk-shell-main">
          <AnnouncementBanner />
          {children}
        </main>
      </div>
    </ThemeProvider>
  );
}
