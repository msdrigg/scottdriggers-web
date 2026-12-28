import type { ReactNode } from "react";
import Link from "next/link";
import ResponsiveImage from "@/components/ResponsiveImage";
import RoamLinks from "@/components/roam/RoamLinks";
import {
    direction,
    labels,
    languageName,
    locales,
    parseSlug,
    roamUrl,
} from "@/lib/roam/pages";
import "../../../site.css";
import "../../roam.css";

type Props = {
    children: ReactNode;
    params: Promise<{ slug?: string[] }>;
};

export default async function RoamLayout({ children, params }: Props) {
    const { locale, path } = parseSlug((await params).slug);
    const text = labels(locale);
    return (
        <html lang={locale} dir={direction(locale)}>
            <body className="roam">
                <a className="skip" href="#content">
                    {text.skip}
                </a>
                <header className="mast">
                    <Link className="brand" href={roamUrl(locale, "")}>
                        <ResponsiveImage
                            src="/roam/img/roam-icon.png"
                            width={32}
                            height={32}
                            sizes="32px"
                            loading="eager"
                            alt=""
                        />
                        Roam
                    </Link>
                    <details className="languages">
                        <summary aria-label={text.languages}>
                            {languageName(locale)}
                        </summary>
                        <ul>
                            {locales.map((other) => (
                                <li key={other}>
                                    <a
                                        href={roamUrl(other, path)}
                                        lang={other}
                                        hrefLang={other}
                                        aria-current={
                                            other === locale || undefined
                                        }
                                    >
                                        {languageName(other)}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </details>
                </header>
                <main id="content">
                    {path && (
                        <Link className="back-link" href={roamUrl(locale, "")}>
                            {text.back}
                        </Link>
                    )}
                    {children}
                </main>
                <footer>
                    <span>© {new Date().getFullYear()} Scott Driggers</span>
                    <nav>
                        <a href="/">
                            <ResponsiveImage
                                className="avatar"
                                src="/img/scott-avatar.png"
                                width={20}
                                height={20}
                                sizes="20px"
                                alt=""
                            />
                            Scott Driggers
                        </a>
                        <RoamLinks />
                        <a href="https://discord.gg/FqaTNRccbG">
                            <img
                                src="/roam/img/discord-mark.svg"
                                alt=""
                                width={18}
                                height={18}
                            />
                            Discord
                        </a>
                    </nav>
                </footer>
            </body>
        </html>
    );
}
