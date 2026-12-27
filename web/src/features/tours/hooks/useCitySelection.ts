"use client";

import { useState } from "react";
import { toSelectedLocation, type Division, type SelectedLocation, type TourInput, type VenueCandidate } from "../business";
import { MAX_TOUR_CITIES, TOUR_AREA_TYPE } from "@/constants";

export const useCitySelection = (initialArea: TourInput["area"], candidates: readonly VenueCandidate[]) => {
  const [stateChoice, setStateChoice] = useState(initialArea?.type === TOUR_AREA_TYPE.state ? initialArea.state : "");
  const [locations, setLocations] = useState(() => initialArea?.type === TOUR_AREA_TYPE.cities ? initialArea.locations : []);
  const [modified, setModified] = useState(false);
  const [search, setSearch] = useState("");
  const [selectionError, setSelectionError] = useState("");
  const cityNames = locations.map((city) => city.label);
  const chooseState = (value: string) => {
    setModified(true);
    setStateChoice(value);
    setSearch("");
  };
  const addLocation = (location: SelectedLocation): boolean => {
    if (!locations.some((item) => item.id === location.id)) {
      if (locations.length >= MAX_TOUR_CITIES) {
        setSelectionError(`You can select up to ${MAX_TOUR_CITIES} cities.`);
        return false;
      }
      setModified(true);
      setLocations((previous) => [...previous, location]);
    }
    setSelectionError("");
    setSearch("");
    return true;
  };
  const removeCity = (index: number) => {
    const city = locations[index];
    if (city !== undefined && candidates.some((candidate) => candidate.cityId === city.id)) {
      setSelectionError("Remove this city's venue candidates before removing the city.");
      return;
    }
    setModified(true);
    setLocations((previous) => [...previous.slice(0, index), ...previous.slice(index + 1)]);
    setSelectionError("");
  };
  return {
    stateChoice, modified, search, setSearch, cityNames, locations, selectionError, setSelectionError, chooseState,
    addCity: (city: Division) => { addLocation(toSelectedLocation(city)); },
    addLocation,
    removeCity,
  };
};
