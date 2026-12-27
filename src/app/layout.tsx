import Link from "next/link";
import Script from "next/script";
import ResponsiveImage from "@/components/ResponsiveImage";
import type { Metadata } from "next";
import { site } from "@/lib/posts";
import "./site.css";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Scott Driggers", template: "%s · Scott Driggers" },
  description: "Software projects and technical writing by Scott Driggers.",
  icons: { icon: "/img/scott-avatar.png" },
  alternates: {
    // Next resolves "./" against each page's pathname and metadataBase.
    canonical: "./",
    types: {
      "application/rss+xml": "/blog/rss.xml",
      "application/atom+xml": "/blog/atom.xml",
    },
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {process.env.NODE_ENV === "production" && (
          <Script
            strategy="lazyOnload"
            data-domain="site.msd3.io"
            src="https://plaus-alytics.msd3.io/js/index.js"
          />
        )}
        <header className="mast">
          <Link className="brand" href="/">
            <ResponsiveImage
              src="/img/scott-avatar.png"
              width={38}
              height={38}
              sizes="(max-width: 740px) 31px, 38px"
              loading="eager"
              alt=""
            />
            Scott Driggers
          </Link>
          <nav aria-label="Main">
            <Link href="/projects/">Projects</Link>
            <Link href="/blog/">Blog</Link>
            <Link href="/about/">About</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer>
          <span>© {new Date().getFullYear()} Scott Driggers</span>
          <nav aria-label="Social profiles">
            <a href="https://github.com/msdrigg">
              <img src="/img/github-mark.png" alt="" width={18} height={18} />
              GitHub
            </a>
            <a href="https://www.instagram.com/notscottdriggers">
              <img src="/img/instagram-mark.png" alt="" width={18} height={18} />
              Instagram
            </a>
            <a href="https://www.chess.com/member/thecasualwaffle">
              <img src="/img/chess-mark.png" alt="" width={18} height={18} />
              Chess.com
            </a>
          </nav>
        </footer>
      </body>
    </html>
  );
}
