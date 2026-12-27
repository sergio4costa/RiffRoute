"use client";

import { useEffect, useRef } from "react";
import { LngLatBounds, Marker } from "maplibre-gl";
import type { FeatureCollection, LineString } from "geojson";
import { candidatePairKey, type Itinerary, type ItineraryRouting, type VenueCandidate } from "../business";
import { useBaseMap } from "./useBaseMap";
import {
  BOOKED_VENUE_MARKER_CLASS, CANDIDATE_VENUE_MARKER_CLASS, ITINERARY_MAP_AIR_COLOR_VARIABLE,
  ITINERARY_MAP_AIR_DASH, ITINERARY_MAP_LINE_WIDTH, ITINERARY_MAP_ROAD_COLOR_VARIABLE, ITINERARY_MAP_SOURCES,
  ITINERARY_TRAVEL_MODE, MAP_BOUNDS_PADDING, MAP_ZOOM, VENUE_MARKER_CLASS,
} from "@/constants";

export const useItineraryMap = (
  plan: Itinerary, venues: readonly VenueCandidate[], routing: ItineraryRouting | undefined,
  onSelectEvent: (id: string) => void,
) => {
  const { containerRef, mapRef, ready, error } = useBaseMap(true);
  const cameraRef = useRef("");

  useEffect(() => {
    const map = mapRef.current;
    const mapReference = mapRef;
    const container = containerRef.current;
    if (!ready || map === null || container === null) return;
    const markers: Marker[] = [];
    const bounds = new LngLatBounds();
    const distinct = new globalThis.Map<string, { venue: VenueCandidate; eventId: string; booked: boolean }>();
    for (const [index, event] of plan.events.entries()) {
      const venue = venues[index];
      const existing = distinct.get(venue.id);
      if (existing === undefined || (event.booked && !existing.booked)) {
        distinct.set(venue.id, { venue, eventId: event.id, booked: event.booked });
      }
    }
    for (const { venue, eventId, booked } of distinct.values()) {
      const element = document.createElement("button");
      element.type = "button";
      element.className = `${VENUE_MARKER_CLASS} ${booked ? BOOKED_VENUE_MARKER_CLASS : CANDIDATE_VENUE_MARKER_CLASS}`;
      element.setAttribute("aria-label", `${venue.name} (${booked ? "booked" : "candidate"})`);
      element.addEventListener("click", () => { onSelectEvent(eventId); });
      markers.push(new Marker({ element }).setLngLat([venue.longitude, venue.latitude]).addTo(map));
      bounds.extend([venue.longitude, venue.latitude]);
    }
    const cameraKey = JSON.stringify([...distinct.values()].map(({ venue }) => [venue.longitude, venue.latitude]));
    if (cameraRef.current !== cameraKey) {
      cameraRef.current = cameraKey;
      if (distinct.size === 1) {
        const first = venues[0];
        map.flyTo({ center: [first.longitude, first.latitude], zoom: MAP_ZOOM.venue });
      } else if (distinct.size > 1) map.fitBounds(bounds, { padding: MAP_BOUNDS_PADDING, maxZoom: MAP_ZOOM.city });
    }
    const road: FeatureCollection<LineString> = { type: "FeatureCollection", features: [] };
    const air: FeatureCollection<LineString> = { type: "FeatureCollection", features: [] };
    for (const [index, leg] of plan.legs.entries()) {
      const origin = venues[index];
      const destination = venues[index + 1];
      const lines = leg.mode === ITINERARY_TRAVEL_MODE.air
        ? [[[origin.longitude, origin.latitude], [destination.longitude, destination.latitude]]]
        : routing?.roads.get(candidatePairKey(origin, destination))?.legs ?? [];
      const collection = leg.mode === ITINERARY_TRAVEL_MODE.air ? air : road;
      for (const coordinates of lines) {
        collection.features.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates } });
      }
    }
    for (const [name, data, variable] of [
      [ITINERARY_MAP_SOURCES.road, road, ITINERARY_MAP_ROAD_COLOR_VARIABLE],
      [ITINERARY_MAP_SOURCES.air, air, ITINERARY_MAP_AIR_COLOR_VARIABLE],
    ] as const) {
      map.addSource(name, { type: "geojson", data });
      map.addLayer({
        id: name, type: "line", source: name,
        paint: {
          "line-color": getComputedStyle(container).getPropertyValue(variable).trim(),
          "line-width": ITINERARY_MAP_LINE_WIDTH,
          ...(name === ITINERARY_MAP_SOURCES.air ? { "line-dasharray": [...ITINERARY_MAP_AIR_DASH] } : {}),
        },
      });
    }
    return () => {
      for (const marker of markers) marker.remove();
      if (mapReference.current === map) {
        for (const name of Object.values(ITINERARY_MAP_SOURCES)) { map.removeLayer(name); map.removeSource(name); }
      }
    };
  }, [containerRef, mapRef, ready, plan, venues, routing, onSelectEvent]);
  return { containerRef, error };
};
