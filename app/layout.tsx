import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "react-hot-toast";
import { TimerProvider } from "@/context/TimerContext";
import RealtimeProvider from "./ably-provider";
import { Header, LogoutWrapper, SessionTimerUI, SideNav } from "./components";
import Footer from "./components/Footer";
import Providers from "./providers";
import "./globals.css";
import { ThemeProvider } from "@teispace/next-themes";
import { getTheme, getThemeScript } from "@teispace/next-themes/server";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import RealtimeNotifications from "./realtime-notifications";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("metadata");
  return {
    title: t("title"),
    description: t("description"),
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [locale, messages, storedTheme, headerT] = await Promise.all([
    getLocale(),
    getMessages(),
    getTheme({ headers: {} }),
    getTranslations("header"),
  ]);

  const initialTheme =
    storedTheme === "dark" || storedTheme === "light" ? storedTheme : undefined;

  const themeScript = getThemeScript({
    attribute: "class",
    defaultTheme: "light",
    enableSystem: false,
    initialTheme,
  });

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: anti-FOUC */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
        cz-shortcut-listen="true"
      >
        {/* nuqs keeps the invoice list filters in the URL so a reload, a shared
            link or the Back button restores the same view. */}
        <NuqsAdapter>
          <NextIntlClientProvider locale={locale} messages={messages}>
            <ThemeProvider
              attribute="class"
              defaultTheme="light"
              enableSystem={false}
              initialTheme={initialTheme}
              noScript
            >
              <LogoutWrapper>
                <TimerProvider>
                  <Providers>
                    <RealtimeProvider>
                      <RealtimeNotifications />
                      <a
                        href="#main-content"
                        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-400 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:text-black focus:shadow-lg dark:focus:bg-gray-800 dark:focus:text-white"
                      >
                        {headerT("skipToContent")}
                      </a>
                      <div className="flex min-h-dvh">
                        <SideNav />
                        <div className="flex min-w-0 flex-1 flex-col">
                          <Header />
                          <main
                            id="main-content"
                            tabIndex={-1}
                            className="flex-1"
                          >
                            {children}
                          </main>
                          <Footer />
                        </div>
                      </div>
                      <Toaster
                        position="top-right"
                        reverseOrder={false}
                        toastOptions={{
                          className:
                            "bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100",
                        }}
                      />
                      <SessionTimerUI />
                    </RealtimeProvider>
                  </Providers>
                </TimerProvider>
              </LogoutWrapper>
            </ThemeProvider>
          </NextIntlClientProvider>
        </NuqsAdapter>
      </body>
    </html>
  );
}
