import Link from "next/link";
import type { ReactNode } from "react";
import { Cover } from "./Posts";
import { posts, tagSlug } from "@/lib/posts";

type Project = {
    name: string;
    repo: string;
    description: ReactNode;
    icon?: string;
    stars?: number;
    private?: boolean;
    post?: string;
    tag?: string;
    website?: string;
    reportUrl?: string;
    demo?: boolean;
    link?: [string, string];
    summary?: string;
    subtitle?: string;
};

const roam = {
    name: "Roam",
    repo: "roam",
    icon: "roam",
    website: "https://scottdriggers.com/roam/",
    subtitle: "A remote for Roku and Apple TV",
    summary: "60,000 downloads",
    stars: 51,
    description:
        "I wanted to mute my TV from my Mac without getting up to find the remote. I kept having ideas for more features and now I have a full app for apple tv and roku that runs on all apple devices (even Apple TV lol).",
    link: [
        "App Store",
        "https://apps.apple.com/us/app/roam-a-better-remote-for-roku/id6469834197",
    ],
    tag: "roam",
} satisfies Project;

const rayTracing = {
    name: "RayTracing",
    repo: "RayTracing",
    reportUrl: "https://github.com/msdrigg/RayTracing/blob/main/Report.pdf",
    icon: "raytracing",
    subtitle: "Radio waves in the ionosphere",
    summary: "Physics capstone at Clemson",
    stars: 7,
    description:
        "RayTracing was my physics capstone project. Instead of simulating a wave's movement throught the atmosphere timestep-by-timestep, this project takes a start and an endpoint and calcuates which ray path(s) would pass through both. It was quite an interesting project combining optimization work, physics simulations and modeling.",
    link: ["Research archive", "https://doi.org/10.5281/zenodo.4734289"],
} satisfies Project;

export const highlights = [
    { ...roam, href: roam.website },
    { ...rayTracing, href: `/projects/#${rayTracing.repo}` },
];

export const current: Project[] = [
    roam,
    {
        name: "Kobo Wikipedia Dictionary",
        repo: "kobo-wikipedia-dict",
        post: "kobo-wikipedia-dict",
        description:
            "The summary of almost every english Wikipedia entry is small enough to fit in a couple of GB. This project combines wikipedia article reading stats with a compressor tocreate a Kobo offline reading dictionary built on wikipedia summaries.",
    },
    {
        name: "cosmic-monitor-positiond",
        repo: "cosmic-monitor-positiond",
        icon: "cosmic",
        stars: 2,
        description:
            "My monitors kept swapping places when my Linux desktop woke up. I wrote a Rust service to restore their layout on COSMIC.",
        post: "cosmic-de-wayland-monitor-positiond",
    },
    {
        name: "simple-mqtt-rs",
        repo: "simple-mqtt-rs",
        post: "simple-mqtt-rs",
        description:
            "I wrote a Rust MQTT client so one Tokio task can handle messages, keepalive, and shutdown.",
    },
];

export const reverseEngineering: Project[] = [
    {
        name: "swift-appclipcode",
        repo: "swift-appclipcode",
        icon: "appclipcode",
        description:
            "I dug through Apple's App Clip Code Generator application to figure out how Apple turns a URL into the rings of an App Clip Code. I built this Swift package to generate app clip code SVGs or render app clip images in-app so an app can export it's own app clip images on the fly.",
    },
    {
        name: "swift-roku-sas",
        repo: "swift-roku-sas",
        icon: "roku-sas",
        description:
            "To get headphones mode working in Roam, I rebuilt Roku’s audio receiver in Swift.",
    },
    {
        name: "iMessage Viewer",
        repo: "imessage-viewer-macos",
        description:
            "I decoded the way Messages stores conversations on a Mac so I could export them as HTML, complete with tapbacks, edit history, and playable voice messages.",
    },
];

export const past: Project[] = [
    rayTracing,
    {
        name: "Dotbot Crossplatform",
        repo: "dotbot-crossplatform",
        stars: 9,
        description:
            "I used to use dotbot and got annoyed that it didn't work on linux and windows well. This Dotbot plugin translates paths and can copy files when Windows won’t let it create a symlink.",
    },
    {
        name: "Bitwarden Cleaner",
        repo: "BitwardenCleaner",
        stars: 2,
        description:
            "This is an offline Python script that cleans up URLs and removes duplicates from a Bitwarden export. I created this when migrating into Bitwarden from Lastpass (RIP).",
    },
    {
        name: "Columbia Parking Monitor",
        repo: "columbia-parking-monitor",
        description:
            "This project is a Python script that checked for my parking tickets in Columbia SC, and emails the details, photos, and a map link.",
    },
    {
        name: "COVID-19 in South Carolina",
        repo: "CleanCoronavirusHeatMap",
        description:
            "I made this project for a college class. It's an interactive county map of South Carolina’s first month of reported COVID-19 statistics, day by day in March 2020.",
        post: "covid-early-spread-sc",
        demo: true,
    },
    {
        name: "Double Pendulum",
        repo: "DoublePendulumVisualization",
        description:
            "This project was for the same visualization class. I built this simulation to show what 'chaos' means in physics.",
        post: "double-pendulum-chaos-visualization",
        demo: true,
    },
    {
        name: "LSAT Warthog",
        repo: "scottdriggers-web/tree/main/blog/2025-05-26-lsat-warthog-full-test-pdf-printer",
        description:
            "A browser tool that lays out LSAT practice tests for printing so you can work through them on paper.",
        post: "lsat-warthog-full-test-pdf-printer",
        demo: true,
    },
];

export function Stars({ count }: { count: number }) {
    return (
        <span className="stars">
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor">
                <path d="M10 0 13 6.7 20 7.5 14.8 12.4 16.2 19.5 10 16 3.8 19.5 5.2 12.4 0 7.5 7 6.7Z" />
            </svg>{" "}
            {count}{" "}
            <span className="sr-only">GitHub </span>stars
        </span>
    );
}

export function ProjectList({ items }: { items: Project[] }) {
    return (
        <ul className="projectList">
            {items.map((project) => {
                const { name, repo, icon, stars, summary, link, description } =
                    project;
                const url = `https://github.com/msdrigg/${repo}`;
                const post =
                    project.post &&
                    posts.find((p) => p.slug === project.post);
                return (
                    <li key={repo} id={repo.split("/").pop()}>
                        <div>
                            <h3>
                                <a href={project.website ?? url}>{name}</a>
                            </h3>
                            {(summary || stars) && (
                                <div className="projectMetrics">
                                    {summary && <span>{summary}</span>}
                                    {stars && (
                                        <a
                                            href={url + "/stargazers"}
                                            aria-label={`${name}, ${stars} GitHub stars`}
                                        >
                                            <Stars count={stars} />
                                        </a>
                                    )}
                                </div>
                            )}
                            <p>{description}</p>
                            <div className="projectLinks">
                                {project.website && (
                                    <a href={project.website}>Website and support →</a>
                                )}
                                <a
                                    href={url}
                                    aria-label={`${name} on GitHub${project.private ? " (private)" : ""}`}
                                >
                                    GitHub{project.private && " (private)"} ↗
                                </a>
                                {link && <a href={link[1]}>{link[0]} ↗</a>}
                                {project.reportUrl && (
                                    <a href={project.reportUrl}>
                                        View report (PDF) ↗
                                    </a>
                                )}
                                {project.tag && (
                                    <Link href={`/blog/tags/${tagSlug(project.tag)}/`}>
                                        Read the posts →
                                    </Link>
                                )}
                                {post && (
                                    <Link href={`/blog/${post.slug}/`}>
                                        {post.draft
                                            ? "Read the draft"
                                            : project.demo
                                              ? "Try it"
                                              : "Read the post"}{" "}
                                        →
                                    </Link>
                                )}
                            </div>
                        </div>
                        {icon ? (
                            <img
                                src={`/img/${icon}-128.webp`}
                                width={64}
                                height={64}
                                loading="lazy"
                                alt=""
                            />
                        ) : (
                            post && (
                                <Cover
                                    post={post}
                                    thumbnail
                                    thumbnailSizes="(max-width: 740px) 104px, 128px"
                                />
                            )
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
