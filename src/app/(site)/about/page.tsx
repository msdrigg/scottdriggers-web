import ResponsiveImage from "@/components/ResponsiveImage";
export const metadata = { title: "About" };
const work = [
    ["June 2021–Present", "Technical Founder", "Adrisco"],
    [
        "2020-2021",
        "Data Scientist · Software Engineer",
        "Poltys Inc.",
        "I developed machine learning models and embedded applications for fall risk and algorithms for indoor location tracking.",
    ],
    [
        "Summer 2020",
        "Research Intern",
        "Oak Ridge National Lab",
        "I used machine learning to improve the performance of physics simulations.",
    ],
    [
        "Summer 2019",
        "Research Intern",
        "Clemson University · SIN Group",
        "I worked on a 3D-printed ion beam deflector, wrote temperature control software for the vacuum chamber, and visualized ion scattering simulations.",
    ],
    [
        "2018–2021",
        "B.S. Physics and B.S. Mathematics",
        "Clemson University",
        "I focused on computational and theoretical physics and pure mathematics.",
    ],
];
export default function About() {
    return (
        <article className="prose">
            <ResponsiveImage
                className="portrait"
                src="/img/scott-avatar.png"
                sizes="(max-width: 740px) 70px, 115px"
                loading="eager"
                width={115}
                height={115}
                alt="Scott Driggers"
            />
            <h1>About me</h1>
            <p>
                I'm a software engineer in Chicago. I graduated with a B.S. in physics and mathematics at Clemson
                University in 2021, and I have been working as a software developer and startup founder since then.
            </p>
            <p>
                I’m currently working on healthcare software, Bluetooth-enabled mobile
                apps, data visualization, networking and machine learning. I enjoy writing
                software in Rust when I can and typescript when I can't. I’m interested in
                embedded systems and hardware design but I haven't done much of it yet.
            </p>
            <p>
                Outside of work, I enjoy ultimate frisbee, BJJ, hiking, rock climbing, and any other
                outdoorsy stuff. I'm also currently exploring Chicago so hmu if you live in the area and know cool places.
            </p>
            <h2>Experience</h2>
            {work.map(([date, title, org, text]) => (
                <section className="job" key={date}>
                    <time>{date}</time>
                    <h3>{title}</h3>
                    <strong>{org}</strong>
                    {text && <p>{text}</p>}
                </section>
            ))}
            <ResponsiveImage
                className="hiking-photo"
                src="/img/scott-hiking.webp"
                alt="Scott Driggers beside a wooden trail sign in the woods"
                loading="lazy"
            />
        </article>
    );
}
