import "./globals.css";
export const metadata = { title: "Glowleaf Outreach", description: "Creator outreach & fee negotiation" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
