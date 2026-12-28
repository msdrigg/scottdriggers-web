import type { PropsWithChildren } from "react";
import ResponsiveImage from "@/components/ResponsiveImage";

type Visual =
    | { screen: "network"; example: string; ip: string; gateway: string }
    | {
          screen: "settings" | "add" | "behavior" | "touchpad" | "widget";
          alt: string;
      };

export default function GuideStep(props: PropsWithChildren<Visual>) {
    return (
        <section className="guide-step">
            <div>{props.children}</div>
            {props.screen === "network" ? (
                <figure className="network-example">
                    <figcaption>{props.example}</figcaption>
                    <dl>
                        <div>
                            <dt>{props.ip}</dt>
                            <dd dir="ltr">192.168.1.42</dd>
                        </div>
                        <div>
                            <dt>{props.gateway}</dt>
                            <dd dir="ltr">192.168.1.1</dd>
                        </div>
                    </dl>
                </figure>
            ) : (
                <div
                    className={`guide-shot guide-shot--${props.screen}`}
                    dir="ltr"
                >
                    <ResponsiveImage
                        src={`/roam/img/guides/${props.screen === "behavior" ? "settings" : props.screen}.webp`}
                        alt={props.alt}
                        sizes="(max-width: 740px) min(100vw - 44px, 440px), 440px"
                    />
                </div>
            )}
        </section>
    );
}
