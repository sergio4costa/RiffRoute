import { safeVenueLink } from "../business";

interface VenueLinksProps {
  readonly label: string;
  readonly values: readonly string[] | null;
}

export const VenueLinks = ({ label, values }: VenueLinksProps) => (
  values !== null && values.length > 0 && <div>
    <dt>{label}</dt>
    <dd>{values.map((value) => {
      const href = safeVenueLink(value);
      return <div key={value}>{href === undefined ? <span>{value}</span>
        : <a href={href} target="_blank" rel="noopener noreferrer">{value}</a>}</div>;
    })}</dd>
  </div>
);
