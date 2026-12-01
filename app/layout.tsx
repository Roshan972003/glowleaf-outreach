import "./globals.css";
export const metadata = { title: "Glowleaf Outreach", description: "Creator outreach & fee negotiation" };
export const viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F5F5F7" }, { media: "(prefers-color-scheme: dark)", color: "#0C0C0E" }] };

// Runs before first paint so there is no light/dark flash.
const THEME_INIT = `(function(){try{var t=localStorage.getItem("gl-theme")||"system";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_INIT }} /></head>
      <body>{children}</body>
    </html>
  );
}
