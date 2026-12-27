"use client";

import { useEffect, useRef } from "react";
import { LngLatBounds, Marker } from "maplibre-gl";
import type { Division, SelectedLocation, Venue, VenueCandidate } from "../business";
import { useBaseMap } from "./useBaseMap";
import {
  BOOKED_VENUE_MARKER_CLASS, CANDIDATE_VENUE_MARKER_CLASS, MAP_ACCENT_VARIABLE, MAP_BOUNDS_PADDING, MAP_ZOOM, US_MAP_CENTER,
  EXPLORER_PANEL, SELECTED_VENUE_MARKER_CLASS, VENUE_MARKER_CLASS,
} from "@/constants";

export const useTourMap = (
  state: Division | undefined, locations: readonly SelectedLocation[], focusedVenue: SelectedLocation | undefined,
  venues: readonly Venue[], candidates: readonly VenueCandidate[], onSelectVenue: (venue: Venue) => void,
  panel?: (typeof EXPLORER_PANEL)[keyof typeof EXPLORER_PANEL],
  bookedVenueIds: readonly string[] = [],
) => {
  const { containerRef, mapRef, ready, error } = useBaseMap(false);
  const cameraRef = useRef("");
  const cameraFocusRef = useRef<SelectedLocation | undefined>(undefined);
  useEffect(() => () => {
      cameraRef.current = "";
      cameraFocusRef.current = undefined;
  }, []);

  useEffect(() => { mapRef.current?.resize(); }, [mapRef, panel, ready]);
  useEffect(() => {
    if (ready && panel === EXPLORER_PANEL.map && focusedVenue !== undefined) {
      containerRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [containerRef, panel, ready, focusedVenue]);

  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    if (map === null || container === null) return;
    const areaPoints = state === undefined ? locations : [...locations, state];
    const points = focusedVenue !== undefined ? [focusedVenue] : venues.length > 0 ? venues : areaPoints;
    const color = getComputedStyle(container).getPropertyValue(MAP_ACCENT_VARIABLE).trim();
    const markers = locations.map((point) => new Marker({ color })
      .setLngLat([point.longitude, point.latitude]).addTo(map));
    const candidateIds = new Set(candidates.map((candidate) => candidate.id));
    const bookedIds = new Set(bookedVenueIds);
    for (const venue of venues) {
      const element = document.createElement("button");
      element.type = "button";
      element.className = venue.id === focusedVenue?.id ? SELECTED_VENUE_MARKER_CLASS : VENUE_MARKER_CLASS;
      if (candidateIds.has(venue.id)) element.classList.add(CANDIDATE_VENUE_MARKER_CLASS);
      if (bookedIds.has(venue.id)) element.classList.add(BOOKED_VENUE_MARKER_CLASS);
      element.setAttribute("aria-label", `View ${venue.name}${bookedIds.has(venue.id) ? " (booked)" : candidateIds.has(venue.id) ? " (selected candidate)" : ""}`);
      element.title = venue.name;
      element.addEventListener("click", () => { onSelectVenue(venue); });
      markers.push(new Marker({ element }).setLngLat([venue.longitude, venue.latitude]).addTo(map));
    }
    const zoom = focusedVenue !== undefined || venues.length > 0 ? MAP_ZOOM.venue : locations.length > 0 ? MAP_ZOOM.city : MAP_ZOOM.state;
    const cameraKey = JSON.stringify({ points: points.map(({ longitude, latitude }) => [longitude, latitude]), zoom, panel });
    if (cameraRef.current !== cameraKey || (focusedVenue !== undefined && cameraFocusRef.current !== focusedVenue)) {
      cameraRef.current = cameraKey;
      cameraFocusRef.current = focusedVenue;
      if (points.length === 1) {
        map.flyTo({ center: [points[0].longitude, points[0].latitude], zoom });
      } else if (points.length > 1) {
        const bounds = new LngLatBounds();
        for (const point of points) bounds.extend([point.longitude, point.latitude]);
        map.fitBounds(bounds, { padding: MAP_BOUNDS_PADDING, maxZoom: zoom });
      } else {
        map.flyTo({ center: US_MAP_CENTER, zoom: MAP_ZOOM.country });
      }
    }
    return () => { for (const marker of markers) marker.remove(); };
  }, [containerRef, mapRef, state, locations, ready, focusedVenue, venues, candidates, onSelectVenue, panel, bookedVenueIds]);

  return { containerRef, error };
};
