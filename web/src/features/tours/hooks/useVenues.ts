"use client";

import { skipToken, useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import type { Division, TourInput, Venue } from "../business";
import {
  filterVenues, suggestedVenueCities, VENUE_PAGE_SIZE, venueMapLocation, venueMatchesCities, type VenueCategoryFilter,
} from "../business";
import { getCities, getVenueManifest, getVenues } from "../services";
import {
  CATALOG_STALE_TIME, DEFAULT_VENUE_CATEGORY, OVERTURE_CITIES_QUERY, OVERTURE_QUERY_KEY,
  OVERTURE_VENUE_MANIFEST_QUERY, OVERTURE_VENUES_QUERY, QUERY_AUTOMATIC_RETRIES, TOUR_AREA_TYPE,
  EXPLORER_PANEL,
} from "@/constants";

export const useVenues = (area: TourInput["area"], state: Division | undefined) => {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<VenueCategoryFilter>(DEFAULT_VENUE_CATEGORY);
  const [page, setPage] = useState(0);
  const [panel, setPanel] = useState<(typeof EXPLORER_PANEL)[keyof typeof EXPLORER_PANEL]>(EXPLORER_PANEL.cities);
  const [activeCityIds, setActiveCityIds] = useState<string[]>();
  const [candidateError, setCandidateError] = useState("");
  const [focusedVenue, setFocusedVenue] = useState<{
    readonly venue: Venue; readonly cityScope: string;
  }>();
  const [mapVenue, setMapVenue] = useState<{
    readonly venue: Venue; readonly cityScope: string;
  }>();
  const previewingState = area?.type !== TOUR_AREA_TYPE.cities && state !== undefined;
  const stateRegion = state?.region ?? "";
  const stateCities = useQuery({
    queryKey: [OVERTURE_QUERY_KEY, OVERTURE_CITIES_QUERY, stateRegion],
    queryFn: () => getCities(stateRegion),
    enabled: previewingState, retry: QUERY_AUTOMATIC_RETRIES, staleTime: CATALOG_STALE_TIME, refetchInterval: CATALOG_STALE_TIME,
  });
  const cityLocations = area?.type === TOUR_AREA_TYPE.cities ? area.locations : undefined;
  const cities = useMemo(() => {
    const saved = cityLocations ?? [];
    const suggested = suggestedVenueCities(stateCities.data ?? []);
    if (previewingState) return suggested;
    return [...saved, ...suggested.filter((city) => activeCityIds?.includes(city.id)
      && !saved.some((location) => location.id === city.id))];
  }, [cityLocations, previewingState, stateCities.data, activeCityIds]);
  const activeCities = useMemo(() => activeCityIds === undefined ? cities.slice(0, 1)
    : cities.filter((city) => activeCityIds.includes(city.id)), [cities, activeCityIds]);
  const suggesting = previewingState || activeCities.some((city) => !cityLocations?.some((location) => location.id === city.id));
  const cityScope = JSON.stringify(activeCities.map((city) => city.id).sort());
  const regions = [...new Set(cities.map((city) => city.region))].sort();
  const manifest = useQuery({
    queryKey: [OVERTURE_QUERY_KEY, OVERTURE_VENUE_MANIFEST_QUERY],
    queryFn: ({ signal }) => getVenueManifest(signal),
    enabled: regions.length > 0, retry: QUERY_AUTOMATIC_RETRIES, staleTime: CATALOG_STALE_TIME, refetchInterval: CATALOG_STALE_TIME,
  });
  const manifestData = manifest.data;
  const catalog = useQuery({
    queryKey: [OVERTURE_QUERY_KEY, OVERTURE_VENUES_QUERY, regions],
    queryFn: manifestData === undefined ? skipToken : ({ signal }) => getVenues(regions, manifestData, signal),
    enabled: regions.length > 0,
    retry: QUERY_AUTOMATIC_RETRIES, staleTime: CATALOG_STALE_TIME, refetchInterval: CATALOG_STALE_TIME,
  });
  const results = useMemo(() => filterVenues(catalog.data ?? [], activeCities, search, category),
    [catalog.data, activeCities, search, category]);
  const pages = Math.max(1, Math.ceil(results.length / VENUE_PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  const focused = focusedVenue?.cityScope === cityScope
    && results.some((venue) => venue.id === focusedVenue.venue.id);
  const mapFocused = mapVenue?.cityScope === cityScope
    && results.some((venue) => venue.id === mapVenue.venue.id);
  const error = (previewingState ? stateCities.error : null)
    ?? (regions.length > 0 ? manifest.error ?? catalog.error : null);
  const focusVenue = useCallback((venue: Venue) => {
    setFocusedVenue({ venue, cityScope }); setMapVenue({ venue, cityScope }); setPanel(EXPLORER_PANEL.venues);
  }, [cityScope]);
  const showVenueOnMap = (venue: Venue) => {
    setMapVenue({ venue, cityScope }); setPanel(EXPLORER_PANEL.map);
  };
  const focusedLocation = useMemo(() => mapFocused ? venueMapLocation(mapVenue.venue) : undefined, [mapFocused, mapVenue]);
  return {
    cities, activeCities, suggesting, manifest: manifest.data, panel, setPanel, candidateError,
    chooseCity: (id: string) => {
      setActiveCityIds((previous) => {
        const selected = previous ?? cities.slice(0, 1).map((city) => city.id);
        return selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
      });
      setFocusedVenue(undefined); setMapVenue(undefined); setPage(0); setSearch(""); setCandidateError(""); setPanel(EXPLORER_PANEL.venues);
    },
    cityForVenue: (venue: Venue) => {
      const matches = activeCities.filter((city) => venueMatchesCities(venue, [city]));
      if (matches.length !== 1) {
        setCandidateError("Could not identify one city for this venue. Select only one matching city before adding it as a candidate.");
        return undefined;
      }
      setCandidateError("");
      return matches[0];
    },
    clearCandidateError: () => { setCandidateError(""); },
    loading: (previewingState && stateCities.isFetching) || (regions.length > 0 && (manifest.isFetching || catalog.isFetching)),
    error,
    ready: activeCities.length > 0 && catalog.data !== undefined,
    venues: results.slice(currentPage * VENUE_PAGE_SIZE, (currentPage + 1) * VENUE_PAGE_SIZE), mapVenues: results,
    total: results.length, currentPage, pages, search, category,
    selectedVenue: focused ? focusedVenue.venue : undefined,
    focusedLocation, focusVenue, showVenueOnMap,
    viewVenue: (venue: Venue) => { focusVenue(venue); showVenueOnMap(venue); },
    clearVenue: () => { setFocusedVenue(undefined); setMapVenue(undefined); },
    changeSearch: (value: string) => { setSearch(value); setPage(0); },
    changeCategory: (value: VenueCategoryFilter) => { setCategory(value); setPage(0); },
    previousPage: () => { setPage(Math.max(0, currentPage - 1)); },
    nextPage: () => { setPage(Math.min(pages - 1, currentPage + 1)); },
    retry: () => {
      if (previewingState && stateCities.error !== null) void stateCities.refetch();
      else if (manifest.error !== null) void manifest.refetch();
      else void catalog.refetch();
    },
  };
};
