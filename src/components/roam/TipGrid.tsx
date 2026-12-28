type Tier = { name: string; emoji: string; price: string; url: string };

export default function TipGrid({ tiers }: { tiers: Tier[] }) {
    return (
        <div className="tips">
            {tiers.map((tier) => (
                <a
                    key={tier.url}
                    href={tier.url}
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    <span className="tip-emoji">{tier.emoji}</span>
                    <strong>{tier.name}</strong>
                    <span className="tip-price">{tier.price}</span>
                </a>
            ))}
        </div>
    );
}
