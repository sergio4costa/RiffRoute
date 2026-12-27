"use client";

import { useQuery } from "@tanstack/react-query";
import { useState, type SyntheticEvent } from "react";
import type { Venue } from "../business";
import { getVenueWebsites } from "../services";
import { QUERY_AUTOMATIC_RETRIES, WEBSITE_CHECK_STALE_TIME, WEBSITE_QUERY_KEY } from "@/constants";

export const useVenueWebsites = (venue: Venue, selected: boolean) => {
  const [expanded, setExpanded] = useState(false);
  const region = venue.addresses[0]?.region ?? "";
  const query = useQuery({
    queryKey: [WEBSITE_QUERY_KEY, region, venue.id],
    queryFn: ({ signal }) => getVenueWebsites(region, venue.id, signal),
    enabled: (selected || expanded) && (venue.websites?.length ?? 0) > 0,
    retry: QUERY_AUTOMATIC_RETRIES, staleTime: WEBSITE_CHECK_STALE_TIME, refetchOnWindowFocus: false,
  });
  return {
    websites: query.isFetching || query.error !== null ? [] : query.data?.websites ?? [],
    unavailable: query.data?.unavailable ?? 0,
    timedOut: query.data?.timedOut ?? 0,
    checking: query.isFetching, error: query.error,
    retry: () => { void query.refetch(); },
    onToggle: (event: SyntheticEvent<HTMLDetailsElement>) => { setExpanded(event.currentTarget.open); },
  };
};
