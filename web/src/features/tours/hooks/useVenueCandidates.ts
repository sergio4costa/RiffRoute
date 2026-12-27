"use client";

import { useState } from "react";
import type { SelectedLocation, TourRecord, Venue, VenueCandidate } from "../business";

export const useVenueCandidates = (tour: TourRecord | undefined) => {
  const [candidates, setCandidates] = useState<VenueCandidate[]>(tour?.candidates ?? []);
  const [error, setError] = useState("");
  const remove = (id: string) => {
    if (tour?.itinerary?.events.some((event) => event.candidateId === id)) {
      setError("Reassign this venue's events in the tour plan before removing it.");
      return;
    }
    setCandidates((previous) => previous.filter((item) => item.id !== id));
    setError("");
  };
  const add = (venue: Venue, city: SelectedLocation) => {
    setError("");
    setCandidates((previous) => previous.some((item) => item.id === venue.id) ? previous : [...previous, {
      id: venue.id, name: venue.name, cityId: city.id, city: city.label, region: city.region,
      longitude: venue.longitude, latitude: venue.latitude,
    }]);
  };
  return { candidates, add, remove, error };
};
