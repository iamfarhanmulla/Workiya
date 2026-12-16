// eslint-disable-next-line camelcase -- next/font/google names each export after the font family
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import "./styles/tokens-base.css";
import "./styles/tokens-light.css";
import "./styles/tokens-dark.css";
import "./styles/tokens-accent.css";
import "./globals.css";
import "./styles/ui-base.css";
import "./styles/ui-buttons-forms.css";
import "./styles/ui-badges.css";
import "./styles/ui-cards-tables.css";
import "./styles/ui-overlays.css";
import "./styles/ui-pages.css";
import "./styles/ui-hero.css";
import "./styles/ui-shell.css";
import "./styles/ui-panels.css";
import "./styles/organisation.css";
import "./styles/platform.css";
import "./styles/dash-platform.css";
import "./styles/dash-staff.css";
import "./styles/dash-employee.css";
import "./styles/pages-companies.css";
import "./styles/pages-control.css";
import "./styles/pages-field.css";
import "./styles/pages-org.css";
import ReduxProvider from "@/components/ReduxProvider";
import EARLY_SCRIPT from "@/lib/earlyScript";

// The font variables sit on <html> so the tokens (on :root) can read them.
const geistSans = Geist({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-geist",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-geist-mono",
});

export const metadata = {
  title: "Workiya",
  description: "Workiya workforce platform",
};

export default function RootLayout({ children }) {
  return (
    // The early script changes <html> before React hydrates, so its attributes may differ.
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <Script id="wk-early" strategy="beforeInteractive">{EARLY_SCRIPT}</Script>
        <link
          rel="stylesheet"
          // eslint-disable-next-line @stylistic/max-len -- one Google Fonts URL, kept unsplit
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
        />
      </head>
      <body suppressHydrationWarning>
        <ReduxProvider>{children}</ReduxProvider>
      </body>
    </html>
  );
}
