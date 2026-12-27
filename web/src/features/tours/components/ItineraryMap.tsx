"use client";

import type { Itinerary, ItineraryRouting, VenueCandidate } from "../business";
import { useItineraryMap } from "../hooks";

interface ItineraryMapProps {
  readonly plan: Itinerary;
  readonly venues: readonly VenueCandidate[];
  readonly routing: ItineraryRouting | undefined;
  readonly onSelectEvent?: (id: string) => void;
}

const focusEvent = (id: string) => { document.getElementById(`itinerary-event-${id}`)?.scrollIntoView({ block: "nearest" }); };

export const ItineraryMap = ({ plan, venues, routing, onSelectEvent = focusEvent }: ItineraryMapProps) => {
  const { containerRef, error } = useItineraryMap(plan, venues, routing, onSelectEvent);
  return (
    <aside className="map-panel" aria-label="Itinerary map">
      <div className="map-panel-header"><h2>Tour route</h2></div>
      <div className="tour-map itinerary-map" ref={containerRef} />
      <p className="map-attribution">C = candidate · B = booked. Solid lines: road · Dashed lines: approximate air distance.</p>
      {error === "unavailable" && <p role="alert" className="map-warning">The map could not be displayed.</p>}
      {error === "partial" && <p role="alert" className="map-warning">Some map data could not be loaded. The map may be incomplete; check your connection.</p>}
    </aside>
  );
};
