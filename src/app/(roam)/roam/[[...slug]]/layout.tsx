import type { ReactNode } from "react";
import Link from "next/link";
import ResponsiveImage from "@/components/ResponsiveImage";
import Dropdown from "@/components/roam/Dropdown";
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
                    <Dropdown className="languages">
                        <summary aria-label={text.languages}>
                            <svg
                                viewBox="0 0 24 24"
                                width="20"
                                height="20"
                                fill="currentColor"
                                aria-hidden="true"
                            >
                                <path d="M12.87 15.07l-2.54-2.51.03-.03c1.74-1.94 2.98-4.17 3.71-6.53H17V4h-7V2H8v2H1v1.99h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z" />
                            </svg>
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
                    </Dropdown>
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
