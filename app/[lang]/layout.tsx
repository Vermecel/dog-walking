import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "../globals.css";
import { locales } from "@/lib/i18n";
import { InlineScript } from "@/app/ui/inline-script";
import { LanguageToggle } from "@/app/ui/language-toggle";
import { themeScript } from "@/app/ui/theme";
import { ThemeToggle } from "@/app/ui/theme-toggle";
import { getDictionary, localeFromParams } from "./dictionaries";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Prebuild every page in each language
export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const dict = await getDictionary(await localeFromParams(params));
  return dict.metadata;
}

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const locale = await localeFromParams(params);
  const dict = await getDictionary(locale);

  return (
    // data-theme is set only by the theme script and toggle, never here: React
    // would otherwise reset it when switching language (light is the CSS default)
    <html
      lang={locale}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <InlineScript html={themeScript} />
      </head>
      <body className="min-h-full flex flex-col">
        <div className="fixed top-4 right-4 flex gap-2">
          <LanguageToggle locale={locale} text={dict.toggles} />
          <ThemeToggle text={dict.toggles} />
        </div>
        {children}
      </body>
    </html>
  );
}
