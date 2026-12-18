import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { ToastProvider } from "@/components/providers/ToastProvider";
import { ServiceWorkerRegister } from "@/components/layout/ServiceWorkerRegister";
import { getPlatformSettings } from "@/lib/platform/settings";

const jakartaSans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPlatformSettings();
  return {
    title: `${settings.app_name} — ${settings.tagline}`,
    description:
      "Multi-company, server-verified geofenced workforce attendance and leave management platform.",
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: settings.app_name,
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#4f46e5",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = await getPlatformSettings();
  const blurMap = {
    subtle: "10px",
    balanced: "20px",
    intense: "30px",
  };

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${jakartaSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body
        data-3d={String(settings.enable_3d_effects)}
        data-animations={String(settings.enable_animations)}
        data-dashboard-style={settings.dashboard_style || "crystal_gloss"}
        style={
          {
            "--brand-indigo": settings.primary_color,
            "--brand-violet": settings.secondary_color,
            "--brand-cyan": settings.accent_color,
            "--glass-blur": blurMap[settings.glass_intensity] || "20px",
          } as React.CSSProperties
        }
        className="mesh-bg min-h-full font-sans text-slate-900 dark:text-slate-100"
      >
        <ThemeProvider defaultTheme={settings.default_theme}>
          <ToastProvider>
            <ServiceWorkerRegister />
            {children}
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
