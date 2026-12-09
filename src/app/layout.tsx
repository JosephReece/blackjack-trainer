import type { Metadata, Viewport } from "next";
import "@fontsource-variable/besley/wght.css";
import "@fontsource/londrina-solid/latin-400.css";
import "@fontsource/londrina-solid/latin-900.css";
import "@fontsource/gaegu/latin-700.css";
import "./globals.css";

const name = "Joe's Blackjack Trainer";
const description =
  "Practise blackjack basic strategy, card counting, deviations and bet spreads. Play real hands from a shoe or run quick drills, with strategy charts, EV-based mistake reviews and UK house-rule presets.";

export const metadata: Metadata = {
  title: name,
  description,
  applicationName: name,
  authors: [{ name: "Joe" }],
  creator: "Joe",
  keywords: ["blackjack", "basic strategy", "card counting", "Hi-Lo", "true count", "deviations", "Illustrious 18", "bet spread", "trainer"],
  category: "education",
  openGraph: { title: name, description, type: "website", siteName: name },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#5c9659",
  colorScheme: "light",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
