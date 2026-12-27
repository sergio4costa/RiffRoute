"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  populousCities, type CitySuggestion, type TourInput, type VenueCandidate,
} from "../business";
import { getCities, getNationalCities, getStates } from "../services";
import { useCitySelection } from "./useCitySelection";
import {
  CATALOG_STALE_TIME, CITY_SEARCH_SUGGESTION_LIMIT, MIN_CITY_SEARCH_LENGTH,
  OVERTURE_CITIES_QUERY, OVERTURE_NATIONAL_CITIES_QUERY, OVERTURE_QUERY_KEY, OVERTURE_STATES_QUERY,
  QUERY_AUTOMATIC_RETRIES, TOUR_AREA_TYPE, US_COUNTRY_NAME,
} from "@/constants";

export const useGeography = (initialArea: TourInput["area"], candidates: readonly VenueCandidate[] = []) => {
  const queryClient = useQueryClient();
  const { stateChoice, modified, search, setSearch, cityNames, locations, selectionError, setSelectionError,
    chooseState, addCity, addLocation, removeCity } = useCitySelection(initialArea, candidates);
  const states = useQuery({ queryKey: [OVERTURE_QUERY_KEY, OVERTURE_STATES_QUERY], queryFn: getStates,
    retry: QUERY_AUTOMATIC_RETRIES, staleTime: CATALOG_STALE_TIME, refetchInterval: CATALOG_STALE_TIME });
  const selectedState = states.data?.find((state) => state.region === stateChoice || state.name === stateChoice);
  const region = selectedState?.region ?? "";
  const normalized = search.trim().toLocaleLowerCase();
  const cities = useQuery({
    queryKey: [OVERTURE_QUERY_KEY, OVERTURE_CITIES_QUERY, region],
    queryFn: () => getCities(region),
    enabled: region !== "",
    retry: QUERY_AUTOMATIC_RETRIES,
    staleTime: CATALOG_STALE_TIME,
    refetchInterval: CATALOG_STALE_TIME,
  });
  const nationalCities = useQuery({
    queryKey: [OVERTURE_QUERY_KEY, OVERTURE_NATIONAL_CITIES_QUERY],
    queryFn: getNationalCities,
    enabled: stateChoice === "" && normalized.length >= MIN_CITY_SEARCH_LENGTH,
    retry: QUERY_AUTOMATIC_RETRIES,
    staleTime: CATALOG_STALE_TIME,
    refetchInterval: CATALOG_STALE_TIME,
  });
  const activeCities = stateChoice === "" ? nationalCities : cities;
  const suggestedCities = cityNames.length === 0 && normalized.length === 0
    ? populousCities(cities.data ?? [])
    : [];
  const matches: CitySuggestion[] = [];
  if (normalized.length >= MIN_CITY_SEARCH_LENGTH) {
    for (const city of activeCities.data ?? []) {
      if (city.name.toLocaleLowerCase().includes(normalized)) matches.push(city);
      if (matches.length === CITY_SEARCH_SUGGESTION_LIMIT) break;
    }
  }
  const area: TourInput["area"] = !modified && initialArea !== undefined ? initialArea
    : cityNames.length > 0
    ? { type: TOUR_AREA_TYPE.cities, cities: cityNames, locations }
    : selectedState === undefined
      ? initialArea?.type === TOUR_AREA_TYPE.state && stateChoice !== ""
        ? initialArea : { type: TOUR_AREA_TYPE.country, country: US_COUNTRY_NAME }
      : { type: TOUR_AREA_TYPE.state, country: US_COUNTRY_NAME, state: selectedState.name };

  const resolveCity = useMutation({
    mutationFn: async (city: CitySuggestion) => {
      const stateCities = await queryClient.fetchQuery({
        queryKey: [OVERTURE_QUERY_KEY, OVERTURE_CITIES_QUERY, city.region],
        queryFn: () => getCities(city.region),
        retry: QUERY_AUTOMATIC_RETRIES,
        staleTime: CATALOG_STALE_TIME,
      });
      const match = stateCities.find((item) => item.id === city.id && item.region === city.region);
      if (match === undefined) throw new Error("The city was not found in the state catalog.");
      return match;
    },
    onSuccess: addCity,
    onError: () => { setSelectionError("Could not load this city. Please try again."); },
  });
  return {
    states: states.data ?? [], statesPending: states.isPending, statesError: states.error,
    selectedState, stateChoice: selectedState?.region ?? stateChoice, chooseState,
    citiesPending: activeCities.isFetching, citiesError: activeCities.error,
    citySelectionPending: resolveCity.isPending,
    search, setSearch, matches, suggestedCities, cityNames, locations,
    addLocation,
    selectCity: (city: CitySuggestion) => { setSelectionError(""); resolveCity.mutate(city); },
    removeCity, area, selectionError,
  };
};
