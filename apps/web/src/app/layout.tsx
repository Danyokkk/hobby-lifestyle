import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Onest } from "next/font/google";
import { Toaster } from "sonner";
import { BRAND } from "@hobby/config";
import "./globals.css";
import { PwaRegister } from "@/components/pwa";

const onest = Onest({ subsets: ["latin", "cyrillic"], variable: "--font-onest", display: "swap" });
// Code blocks only: never on the critical path.
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap", preload: false });

// The picture people see when the address is shared in a chat or a post.
const SHARE = { url: "/share.png", width: 1200, height: 630, alt: "Hobby Lifestyle: learn any hobby in the free time you really have. Beside it, today's guitar lesson in the app." };

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.url),
  title: { default: `${BRAND.name}: learn any hobby with an AI coach`, template: `%s · ${BRAND.name}` },
  description: BRAND.tagline,
  applicationName: BRAND.name,
  openGraph: { title: BRAND.name, description: BRAND.tagline, url: BRAND.url, siteName: BRAND.name, type: "website", images: [SHARE] },
  twitter: { card: "summary_large_image", title: BRAND.name, description: BRAND.tagline, images: [SHARE] },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192" }], apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Hobby", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Sets the theme before the first paint (no flash): saved choice, else the system setting.
// Theme before first paint, and the device's time zone as a cookie so even the very first server render knows
// the person's own day (the profile learns it a moment later).
const themeScript = `try{var t=localStorage.getItem('theme');var d=t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',d)}catch(e){}try{document.cookie='tz='+encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)+';path=/;max-age=31536000;samesite=lax'}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${onest.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh antialiased">
        {children}
        <PwaRegister />
        {/* Phones and tablets: above the tab bar (and Talk mode's buttons), clear of the iPhone home indicator. */}
        <Toaster
          position="bottom-center"
          offset={{ bottom: "var(--toast-bottom)" }}
          mobileOffset={{ bottom: "var(--toast-bottom)" }}
          toastOptions={{
            className:
              "!rounded-2xl !border !border-line !bg-surface !text-ink !shadow-[var(--shadow-float)] !font-sans",
          }}
        />
      </body>
    </html>
  );
}
