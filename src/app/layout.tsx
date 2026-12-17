import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/_components/navbar/navbar";
import "@fortawesome/fontawesome-free/css/all.min.css";
import NavbarWrapper from "@/_components/navbar/NavbarWrapper";
import AuthGate from "@/_components/AuthGate";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "NOVA",
  description: "NOVE E-WALLET APP",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
    <body className="min-h-screen flex">
  <NavbarWrapper />
  <AuthGate />
  <main className="flex-1">
    {process.env.DEMO_MODE === "true" && (
      <div role="note" className="bg-amber-300 px-4 py-1.5 text-center text-xs font-bold text-[#0B1030]">
        Demo: no real money. Codes are shown on screen and cards are simulated.
      </div>
    )}
    {children}
  </main>
</body>
    </html>
  );
}
