import Link from "next/link";
import ResponsiveImage from "@/components/ResponsiveImage";
import { posts } from "@/lib/posts";
import { List } from "@/components/Posts";
import { highlights, Stars } from "@/components/Projects";
import { ScotlandLink } from "./affinity-for-scotland/Scotland";

export default function Home() {
    return (
        <>
            <section className="hero">
                <div>
                    <h1>
                        Scott Driggers<span>.</span>
                    </h1>
                    <p>
                        I’m a software engineer and startup founder in Chicago.
                        I build apps, reverse engineer the devices I use, and
                        write about what I learn along the way.
                    </p>
                    <nav className="heroLinks" aria-label="About me">
                        <Link href="/about/">More about me →</Link>
                        <ScotlandLink />
                    </nav>
                </div>
                <figure>
                    {/* Account for the 2.15× zoom and desktop object-fit crop. */}
                    <ResponsiveImage
                        src="/img/scott.webp"
                        alt="Scott Driggers smiling at the camera on a climbing wall"
                        sizes="(max-width: 740px) calc(215vw - 94.6px), min(902px, 101.8vw - 65.2px)"
                        loading="eager"
                        fetchPriority="high"
                    />
                </figure>
            </section>
            <section>
                <div className="sectionTitle">
                    <h2>Projects</h2>
                    <Link href="/projects/">All projects →</Link>
                </div>
                <div className="highlights">
                    {highlights.map(
                        ({ repo, name, icon, summary, stars, subtitle }) => (
                            <Link key={repo} href={`/projects/#${repo}`}>
                                <img
                                    src={`/img/${icon}-128.webp`}
                                    width={60}
                                    height={60}
                                    alt=""
                                />
                                <div>
                                    <h3>{name}</h3>
                                    <p>{subtitle}</p>
                                    <div className="projectMetrics">
                                        <span>{summary}</span>
                                        <Stars count={stars} />
                                    </div>
                                </div>
                            </Link>
                        ),
                    )}
                </div>
            </section>
            <section>
                <div className="sectionTitle">
                    <h2>Blog</h2>
                    <Link href="/blog/">All posts →</Link>
                </div>
                <List items={posts.filter((p) => !p.draft).slice(0, 3)} />
            </section>
        </>
    );
}
