import Link from "next/link";
import ResponsiveImage from "@/components/ResponsiveImage";
import { roamUrl } from "@/lib/roam/pages";
import RoamLinks from "./RoamLinks";

type Props = {
    locale: string;
    headline: string;
    intro: string;
    support: string;
    manual: string;
    issues: string;
    features: string;
    contact: string;
};

export default function Overview(props: Props) {
    return (
        <>
            <header className="overview">
                <div>
                    <h1>{props.headline}</h1>
                    <p>{props.intro}</p>
                </div>
                <div className="overview-links">
                    <RoamLinks />
                </div>
                <ResponsiveImage
                    className="overview-preview"
                    src="/roam/img/screenshots.png"
                    sizes="(max-width: 624px) calc(100vw - 44px), 580px"
                    loading="eager"
                    fetchPriority="high"
                    alt=""
                />
            </header>
            <section className="support">
                <h2 id="support">{props.support}</h2>
                <ul>
                    <li>
                        <Link href={roamUrl(props.locale, "manually-add-tv")}>
                            {props.manual}
                        </Link>
                    </li>
                    <li>
                        <a href="#common-issues">{props.issues}</a>
                    </li>
                    <li>
                        <a href="#features">{props.features}</a>
                    </li>
                    <li>
                        <a href="mailto:roam@scottdriggers.com">
                            {props.contact}
                        </a>
                    </li>
                </ul>
            </section>
        </>
    );
}
