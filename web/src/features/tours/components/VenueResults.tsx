"use client";

import { ArrowLeft } from "lucide-react";
import type { useVenues } from "../hooks";
import type { Venue, VenueCandidate } from "../business";
import { VenueCard } from "./VenueCard";
import { ICON_SIZE, OPENSTREETMAP_COPYRIGHT_URL, OVERTURE_ATTRIBUTION_URL, VENUE_CATEGORY_OPTIONS } from "@/constants";

interface VenueResultsProps {
  readonly discovery: ReturnType<typeof useVenues>;
  readonly minimumCapacity: string;
  readonly maximumCapacity: string;
  readonly candidates: readonly VenueCandidate[];
  readonly onToggleCandidate: (venue: Venue) => void;
}

export const VenueResults = ({ discovery, minimumCapacity, maximumCapacity, candidates, onToggleCandidate }: VenueResultsProps) => (
  <section className="venue-panel" aria-labelledby="venues-heading">
    <header className="form-section-heading venue-panel-header">
      {discovery.selectedVenue !== undefined && <button className="tour-button-secondary" type="button" onClick={discovery.clearVenue}>
        <ArrowLeft size={ICON_SIZE.navigation} aria-hidden="true" /> Back to venue results
      </button>}
      <h2 id="venues-heading">{discovery.selectedVenue === undefined ? "Discover venues" : "Venue details"}</h2>
      <p>Overture candidates, not confirmed bookings.</p>
    </header>
    <div className="venue-panel-content">
    <p className="venue-notice">Requested capacity: {minimumCapacity || "—"}–{maximumCapacity || "—"} people.
      Contact each venue to confirm suitability and date availability.</p>
    {discovery.cities.length === 0 && !discovery.loading && discovery.error === null && <p className="field-hint">
      Add cities to explore their venues, or select a state to preview suggested cities.
    </p>}
    {discovery.cities.length > 0 && discovery.activeCities.length === 0 && <p className="field-hint">
      Select one or more cities to explore venues.
    </p>}
    {discovery.activeCities.length > 0 && <p className="field-hint">Venues in {discovery.activeCities.map((city) => city.label).join(" · ")}
      {discovery.suggesting && " · Selecting a candidate also adds this city to your tour."}</p>}
    {discovery.candidateError !== "" && <p role="alert" className="field-error">{discovery.candidateError}</p>}
    {discovery.loading && <p role="status" className="field-hint">Loading Overture venues...</p>}
    {discovery.error !== null && <div role="alert" className="field-error">
      Could not load venues. {discovery.error.message}
      <button className="text-link" type="button" onClick={discovery.retry}>Try again</button>
    </div>}
    {discovery.ready && discovery.error === null && <>
      {discovery.selectedVenue !== undefined ? <>
        <VenueCard venue={discovery.selectedVenue} onShowMap={discovery.focusVenue} selected
          candidate={candidates.some((candidate) => candidate.id === discovery.selectedVenue?.id)} onToggleCandidate={onToggleCandidate} />
      </> : <>
      <div className="venue-filters">
        <label className="tour-label">Search venues
          <input className="tour-input" value={discovery.search} placeholder="Name or street address"
            onChange={(event) => { discovery.changeSearch(event.target.value); }} />
        </label>
        <label className="tour-label">Venue category
          <select className="tour-input" value={discovery.category}
            onChange={(event) => { const option = VENUE_CATEGORY_OPTIONS.find((option) => option.value === event.target.value);
              if (option !== undefined) discovery.changeCategory(option.value); }}>
            {VENUE_CATEGORY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      </div>
      <p className="field-hint" role="status">{discovery.total} venue candidates found</p>
      {discovery.total === 0 && <p className="venue-notice">No candidates match this search in the catalog.
        This does not mean the city has no venues. Try another category, search, or city.</p>}
      <div className="venue-grid">
        {discovery.venues.map((venue) => <VenueCard key={venue.id} venue={venue} onShowMap={discovery.viewVenue}
          candidate={candidates.some((candidate) => candidate.id === venue.id)} onToggleCandidate={onToggleCandidate} />)}
      </div>
      {discovery.pages > 1 && <nav className="venue-pagination" aria-label="Venue results pages">
        <button className="tour-button-secondary" type="button" disabled={discovery.currentPage === 0} onClick={discovery.previousPage}>Previous venues</button>
        <span>Page {discovery.currentPage + 1} of {discovery.pages}</span>
        <button className="tour-button-secondary" type="button" disabled={discovery.currentPage + 1 === discovery.pages} onClick={discovery.nextPage}>Next venues</button>
      </nav>}
      </>}
    </>}
    {discovery.manifest !== undefined && <p className="field-hint">
      Overture release {discovery.manifest.release}. Results match recorded address locality and state, not administrative boundaries.
      Entries may include mislabeled businesses or events. Permanently closed places are excluded.
      Operating status is not live opening-hours or date availability.
      Missing or differently named localities may be omitted; coverage is not complete.
      Data: © <a href={OPENSTREETMAP_COPYRIGHT_URL} target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>,
      {" "}<a href={OVERTURE_ATTRIBUTION_URL} target="_blank" rel="noopener noreferrer">Overture Maps Foundation and source licenses</a>.
    </p>}
    </div>
  </section>
);
