"use client";

import { directDistanceKilometers, flightDurationSeconds, recommendedTravelMode, type ItineraryLeg, type VenueCandidate } from "../business";
import { ITINERARY_TRAVEL_MODE, METERS_PER_KILOMETER, MINUTES_PER_HOUR, SECONDS_PER_MINUTE } from "@/constants";

interface ItineraryLegCardProps {
  readonly leg: ItineraryLeg;
  readonly origin: VenueCandidate;
  readonly destination: VenueCandidate;
  readonly overheadMinutes: number;
  readonly onModeChange: (mode: ItineraryLeg["mode"]) => void;
}

const duration = (seconds: number) => {
  const minutes = Math.ceil(seconds / SECONDS_PER_MINUTE);
  return `${Math.floor(minutes / MINUTES_PER_HOUR)}h ${minutes % MINUTES_PER_HOUR}m`;
};

export const ItineraryLegCard = ({ leg, origin, destination, overheadMinutes, onModeChange }: ItineraryLegCardProps) => {
  const air = flightDurationSeconds(origin, destination, overheadMinutes);
  const recommended = recommendedTravelMode(leg.roadDurationSeconds, air);
  return (
    <section className="itinerary-leg" aria-label={`Travel from ${origin.name} to ${destination.name}`}>
      <h3>Travel: {origin.city} → {destination.city}</h3>
      <p>Road: {leg.roadDurationSeconds === null || leg.roadDistanceMeters === null ? "Unavailable"
        : `${duration(leg.roadDurationSeconds)} · ${(leg.roadDistanceMeters / METERS_PER_KILOMETER).toFixed(1)} km`}</p>
      <p>Air estimate: {duration(air)} · {directDistanceKilometers(origin, destination).toFixed(1)} km direct</p>
      <p className="field-hint">Air is an approximation, not a flight or flight path. Road time is an estimate from Amazon Location.</p>
      <label className="tour-label">Travel method · Recommended: {recommended}
        <select className="tour-input" value={leg.mode} onChange={(event) => {
          onModeChange(event.target.value === ITINERARY_TRAVEL_MODE.air ? ITINERARY_TRAVEL_MODE.air : ITINERARY_TRAVEL_MODE.road);
        }}>
          <option value={ITINERARY_TRAVEL_MODE.road} disabled={leg.roadDurationSeconds === null}>Road</option>
          <option value={ITINERARY_TRAVEL_MODE.air}>Air estimate</option>
        </select>
      </label>
    </section>
  );
};
