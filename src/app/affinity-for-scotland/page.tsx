import Content from "./content.md";
export const metadata = { title: "Affinity for Scotland" };
export default function Page() {
    return (
        <article className="prose">
            <Content />
        </article>
    );
}
