import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Onest } from "next/font/google";
import { BRAND } from "@hobby/config";
import "./globals.css";
import { PwaRegister } from "@/components/pwa";
import { AppToaster } from "@/components/ui/app-toaster";
import { SHARE } from "@/lib/share";

const onest = Onest({ subsets: ["latin", "cyrillic"], variable: "--font-onest", display: "swap" });
// Code blocks only: never on the critical path.
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap", preload: false });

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
// the person's own day (the profile learns it a moment later). A language that came with the home page's address
// (/?lang=ru) is kept the same way, so a quick tap on "Sign in" is already in it.
const themeScript = `try{var t=localStorage.getItem('theme');var d=t?t==='dark':matchMedia('(prefers-color-scheme: dark)').matches;document.documentElement.classList.toggle('dark',d)}catch(e){}try{document.cookie='tz='+encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)+';path=/;max-age=31536000;samesite=lax';var l=location.pathname==='/'&&new URLSearchParams(location.search).get('lang');if(l==='ru'||l==='en')document.cookie='lang='+l+';path=/;max-age=31536000;samesite=lax'}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${onest.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh antialiased">
        {children}
        <PwaRegister />
        <AppToaster />
      </body>
    </html>
  );
}
