import { venueCategoryLabel, venueDisplayCategoryLabel, type Venue } from "../business";
import { VenueLinks } from "./VenueLinks";
import { useVenueWebsites } from "../hooks";
import { US_REGION_PREFIX } from "@/constants";

interface VenueCardProps {
  readonly venue: Venue;
  readonly onShowMap: (venue: Venue) => void;
  readonly selected?: boolean;
  readonly candidate: boolean;
  readonly onToggleCandidate: (venue: Venue) => void;
}

export const VenueCard = ({ venue, onShowMap, selected = false, candidate, onToggleCandidate }: VenueCardProps) => {
  const websites = useVenueWebsites(venue, selected);
  return (
  <article className="venue-card" aria-label={venue.name}>
    <div className="venue-card-heading">
      <h3>{venue.name}</h3>
      <span className="venue-category">{venueDisplayCategoryLabel(venue)}</span>
    </div>
    {venue.addresses.map((address, index) => <p className="venue-address" key={index}>
      {[address.freeform, address.locality, address.region?.replace(US_REGION_PREFIX, ""), address.postcode].filter(Boolean).join(", ")}
    </p>)}
    <p className="field-hint">Reported operating status: {(venue.operatingStatus ?? "unknown").replaceAll("_", " ")}</p>
    <button className="tour-button-secondary" type="button" aria-pressed={candidate}
      onClick={() => { onToggleCandidate(venue); }}>
      {candidate ? "Remove candidate" : "Select as candidate"}
    </button>
    {!selected && <button className="tour-button-secondary" type="button" onClick={() => { onShowMap(venue); }}>View venue &amp; location</button>}
    <details className="venue-details" open={selected} onToggle={websites.onToggle}>
      <summary>Contacts &amp; venue details</summary>
      <dl>
        <VenueLinks label="Websites" values={websites.websites} />
        <VenueLinks label="Social profiles" values={venue.socials} />
        {venue.phones !== null && venue.phones.length > 0 && <div><dt>Phone</dt><dd>{venue.phones.join(", ")}</dd></div>}
        {venue.emails !== null && venue.emails.length > 0 && <div><dt>Email</dt><dd>{venue.emails.join(", ")}</dd></div>}
        <div><dt>Category</dt><dd>{venueDisplayCategoryLabel(venue)}</dd></div>
        <div><dt>Category hierarchy</dt><dd>{venue.categories?.map(venueCategoryLabel).join(" · ") ?? "Unknown"}</dd></div>
      </dl>
      {websites.checking && <p className="field-hint" role="status">Checking websites...</p>}
      {websites.unavailable > websites.timedOut && !websites.checking && <p className="field-hint">Some websites could not be verified and were hidden.</p>}
      {websites.timedOut > 0 && !websites.checking && <div role="status" className="field-hint">
        Some website checks timed out. Links remain hidden.
        <button type="button" className="text-link" onClick={websites.retry}>Try again</button>
      </div>}
      {websites.error !== null && <div role="alert" className="field-error">
        Could not verify websites. Links remain hidden.
        <button type="button" className="text-link" onClick={websites.retry}>Try again</button>
      </div>}
    </details>
  </article>
  );
};
