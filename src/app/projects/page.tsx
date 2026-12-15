import Link from "next/link";
import {
    current,
    past,
    ProjectList,
    reverseEngineering,
} from "@/components/Projects";

export const metadata = {
    title: "Projects",
    description:
        "Scott Driggers’ apps, reverse engineering, physics simulations, and contributions to open source.",
};

const moreProjects = [
    [
        "The Speed of Light",
        <>
            A scrolling comparison of speeds, from growing bamboo to light in a
            vacuum. Inspired by Josh Worth’s{" "}
            <a href="https://www.joshworth.com/dev/pixelspace/pixelspace_solarsystem.html">
                If the Moon Were Only 1 Pixel
            </a>.
        </>,
        "/blog/light-speed-visualization/",
    ],
    [
        "monistor",
        "A GNOME Shell extension that restores a fixed monitor layout. I replaced this project with cosmic-monitor-positiond when I moved to pop-os.",
    ],
    [
        "rtls-ctl",
        "A Rust command-line tool for finding and controlling minew gateways on a local network. I built this to help setup some Minew gateways for a bluetooth project I was working on",
    ],
    [
        "AutoAuthenticate",
        "A prototype browser extension for one-time passcodes. This was one of my first large-scale open source projects, because I hated using duo mobile in college. It's basically un-finished, but it was a fun adventure into protocol reverse-engineering, browser extension development and security work.",
    ],
] as const;

const contributions = [
    [
        "SQLx",
        "SQLx is a a brillaint rust sql toolkit that compile-checks your sql queries against a live db. I fixed a compiler crash when checking SQLite columns.",
        "transact-rs/sqlx/pull/4374",
    ],
    [
        "Google Cloud Rust",
        "GCR is Google's first-party rust library I use in a few projects. I helped Cloud Storage URL signing work across threads in async Rust.",
        "googleapis/google-cloud-rust/pull/4399",
    ],
    [
        "Diesel",
        "Diesel is an older rust sql ORM I used before I found SQLx. I added const generics to the FromSqlRow and AsExpression derive macros.",
        "diesel-rs/diesel/pull/2835",
    ],
    [
        "Helix",
        "Helix is an editor I use freqently with vim-like keybindings. I extended the editor’s indentation settings to support up to 16 spaces. I forget what ungodly reason I had to use 16-space indentation.",
        "helix-editor/helix/pull/7429",
    ],
    [
        "Lexical",
        "Lexical is a really nice web-based text editor framework. I fixed a bug that changed an autocomplete node’s ID when it was cloned.",
        "meta/lexical/pull/4592",
    ],
    [
        "OpenTelemetry Stackdriver",
        "OpenTelemetry Stackdriver is a project allowing rust projects to send traces to GCP Trace. I added fixed their exporter to respect the project TLS roots.",
        "open-telemetry/opentelemetry-rust-contrib/pull/96",
    ],
];

export default function Projects() {
    return (
        <div className="portfolio">
            <div className="sectionTitle">
                <h1>Projects</h1>
                <a href="https://github.com/msdrigg?tab=repositories">
                    All repositories ↗
                </a>
            </div>
            <nav aria-label="Project sections">
                <a href="#current">Current</a>
                <a href="#reverse-engineering">Reverse engineering</a>
                <a href="#past">Past projects</a>
                <a href="#contributions">Open source</a>
            </nav>
            <h2 id="current">Current projects</h2>
            <ProjectList items={current} />
            <h2 id="reverse-engineering">Reverse engineering</h2>
            <p>
                I like exploring the protocols that my apps/devices use, and sometimes I implement my own connections to them.
            </p>
            <ProjectList items={reverseEngineering} />
            <h2 id="past">Past projects</h2>
            <ProjectList items={past} />
            <details className="otherProjects">
                <summary>More projects ({moreProjects.length})</summary>
                <ul className="projectTable">
                    {moreProjects.map(([name, description, href]) => (
                        <li key={name}>
                            {href ? (
                                <Link href={href}>{name} →</Link>
                            ) : (
                                <a href={`https://github.com/msdrigg/${name}`}>
                                    {name} ↗
                                </a>
                            )}
                            <p>{description}</p>
                        </li>
                    ))}
                </ul>
            </details>
            <h2 id="contributions">Open source contributions</h2>
            <p>
                I've contributed to{" "}
                <a href="https://github.com/search?q=is%3Apr+author%3Amsdrigg+is%3Amerged+is%3Apublic+-user%3Amsdrigg&type=pullrequests">
                    a bunch of open source projects
                </a>{" "}
                across a variety of domains, mainly in rust, typescript and python. Here's a few examples.
            </p>
            <ul className="projectTable">
                {contributions.map(([name, change, path]) => (
                    <li key={path}>
                        <a href={`https://github.com/${path}`}>{name} ↗</a>
                        <p>{change}</p>
                    </li>
                ))}
            </ul>
        </div>
    );
}
