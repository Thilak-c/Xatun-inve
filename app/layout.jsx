import localFont from "next/font/local";
import "./globals.css";

const helveticaNow = localFont({
  src: "../public/Font/HelveticaNowTextMedium.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-helvetica-now",
  display: "swap",
});

const boldFont = localFont({
  src: "../public/Font/Bold.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-bold-woff2",
  display: "swap",
});

export const metadata = {
  title: "Stock",
  description: "Live inventory catalog",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${helveticaNow.variable} ${boldFont.variable} ${helveticaNow.className}`}>
      <body className="min-h-screen bg-[#f6f6f6] text-[#111] antialiased">
        {children}
      </body>
    </html>
  );
}
