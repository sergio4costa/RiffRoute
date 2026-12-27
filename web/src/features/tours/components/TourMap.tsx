"use client";

import { MapPinned } from "lucide-react";
import type { Division, SelectedLocation, Venue, VenueCandidate } from "../business";
import { useTourMap } from "../hooks";
import {
  ICON_SIZE, OPENSTREETMAP_COPYRIGHT_URL, OVERTURE_WEBSITE_URL, TOUR_MAP_ID, US_COUNTRY_NAME,
  type EXPLORER_PANEL,
} from "@/constants";

interface TourMapProps {
  readonly state: Division | undefined;
  readonly locations: readonly SelectedLocation[];
  readonly cityCount: number;
  readonly focusedVenue?: SelectedLocation;
  readonly venues: readonly Venue[];
  readonly candidates: readonly VenueCandidate[];
  readonly onSelectVenue: (venue: Venue) => void;
  readonly activeCities?: readonly SelectedLocation[];
  readonly panel?: (typeof EXPLORER_PANEL)[keyof typeof EXPLORER_PANEL];
  readonly bookedVenueIds?: readonly string[];
}

export const TourMap = ({ state, locations, cityCount, focusedVenue, venues, candidates, onSelectVenue, activeCities, panel, bookedVenueIds }: TourMapProps) => {
  const { containerRef, error } = useTourMap(state, locations, focusedVenue, venues, candidates, onSelectVenue, panel, bookedVenueIds);
  const title = cityCount > 0 ? `${cityCount} ${cityCount === 1 ? "city" : "cities"} selected`
    : state === undefined ? US_COUNTRY_NAME : state.name;
  const mapTitle = activeCities === undefined || activeCities.length === 0 ? title : activeCities.length === 1
    ? `${activeCities[0].label} · Venues` : `${activeCities.length} cities · Venues`;
  return (
    <aside className="map-panel" aria-label="Tour area map" id={TOUR_MAP_ID}>
      <div className="map-panel-header">
        <div><p className="eyebrow">YOUR TOUR AREA</p><h2>{mapTitle}</h2></div>
        <MapPinned size={ICON_SIZE.panel} aria-hidden="true" />
      </div>
      <div className="tour-map" ref={containerRef} />
      {activeCities !== undefined && activeCities.length > 0 && <p className="map-attribution">{cityCount > 0 ? title : "City preview · Not added to tour"}</p>}
      <p className="map-attribution">{venues.length} venue markers · All matching results. Select a marker to view details.</p>
      {candidates.length > 0 && <p className="map-attribution">C = selected candidate</p>}
      {bookedVenueIds !== undefined && bookedVenueIds.length > 0 && <p className="map-attribution">B = booked event</p>}
      {focusedVenue !== undefined && <p className="map-attribution">Showing venue: {focusedVenue.label}</p>}
      {error === "unavailable" && <p role="alert" className="map-warning">The map could not be displayed. Check your connection and browser graphics support.</p>}
      {error === "partial" && <p role="alert" className="map-warning">Some map data could not be loaded. The map may be incomplete; check your connection.</p>}
      <p className="map-attribution">
        City data: © <a href={OPENSTREETMAP_COPYRIGHT_URL} target="_blank" rel="noreferrer">OpenStreetMap contributors</a>
        {", "}<a href={OVERTURE_WEBSITE_URL} target="_blank" rel="noreferrer">Overture Maps Foundation</a>.
      </p>
    </aside>
  );
};
