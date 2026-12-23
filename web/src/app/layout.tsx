import type { Metadata, Viewport } from "next";

import { LogoDefs } from "@/components/ds/logo";
import { LanguageSync } from "@/components/language";
import { ThemeSync } from "@/components/theme";
import { THEME_SCRIPT } from "@/lib/theme";

/* The typefaces ship with the app, so building it does not depend on a font server. */
import "@fontsource-variable/atkinson-hyperlegible-next";
import "@fontsource-variable/atkinson-hyperlegible-mono";
import "@fontsource-variable/familjen-grotesk";
import "@fontsource-variable/noto-sans-ethiopic";
import "@fontsource-variable/noto-serif-ethiopic";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "BizzAgent · ቢዝኤጀንት",
    template: "%s · BizzAgent",
  },
  description:
    "A voice-first business agent for Ethiopia, in Amharic, Afaan Oromo and English. Every number and claim shows where it came from.",
  applicationName: "BizzAgent",
};

export const viewport: Viewport = {
  // The light paper colour. ThemeSync updates it when someone chooses dark.
  themeColor: "#F5F9FC",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="light" className="h-full antialiased" suppressHydrationWarning>
      <head>
        {/* Applies a saved theme before the first paint (lib/theme.ts). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <LogoDefs />
        <LanguageSync />
        <ThemeSync />
        {children}
      </body>
    </html>
  );
}
