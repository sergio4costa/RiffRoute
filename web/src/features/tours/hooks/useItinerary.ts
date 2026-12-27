"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  addItineraryDays, applyItineraryRouting, chooseItineraryVenues, formatTourError, itineraryVenues, localDateTimeInput, localEventDate, moveItineraryEventToDate,
  parseLocalDateTime, parseTourDraft, proposeItinerary, proposeItineraryRules, type Itinerary, type ItineraryEvent, type TourRecord,
} from "../business";
import { getItineraryRouting, saveTour } from "../services";
import {
  ITINERARY_QUERY_KEY, ITINERARY_ROUTE_STALE_TIME_MS, MAX_TOUR_DAYS, QUERY_AUTOMATIC_RETRIES, TOURS_QUERY_KEY,
} from "@/constants";
import { useBeforeUnload } from "./useBeforeUnload";

export const useItinerary = (
  tour: TourRecord, onClose: () => void, onBusyChange: (busy: boolean) => void, autoPropose: boolean,
  hasUnsavedTourChanges = false,
) => {
  const [plan, setPlan] = useState<Itinerary | undefined>(tour.itinerary);
  const [acceptedInput, setAcceptedInput] = useState(tour.input);
  const hasDraftChanges = hasUnsavedTourChanges || JSON.stringify(plan) !== JSON.stringify(tour.itinerary)
    || JSON.stringify(acceptedInput) !== JSON.stringify(tour.input);
  useBeforeUnload(() => hasDraftChanges);
  const [error, setError] = useState("");
  const candidates = tour.candidates ?? [];
  const client = useQueryClient();
  const venues = plan === undefined ? [] : itineraryVenues(plan, candidates);
  const routingKey = [ITINERARY_QUERY_KEY, venues.map((venue) => [venue.id, venue.longitude, venue.latitude])];
  const routing = useQuery({
    queryKey: routingKey,
    queryFn: ({ signal }) => getItineraryRouting(venues, signal),
    enabled: venues.length > 0,
    retry: QUERY_AUTOMATIC_RETRIES,
    refetchOnWindowFocus: false,
    staleTime: ITINERARY_ROUTE_STALE_TIME_MS,
  });
  let current: Itinerary | undefined;
  let routingIssue = "";
  if (plan !== undefined && routing.data !== undefined) {
    try { current = applyItineraryRouting(plan, candidates, routing.data); }
    catch (issue) { routingIssue = formatTourError(issue); }
  }
  const proposal = useMutation({
    onMutate: () => { onBusyChange(true); },
    mutationFn: async (selectedTour: TourRecord) => {
      const selected = chooseItineraryVenues(selectedTour);
      const data = await getItineraryRouting(selected);
      return { selected, data, plan: proposeItinerary(selectedTour, selected, data.zones, data.roads, () => crypto.randomUUID()) };
    },
    onSuccess: ({ selected, data, plan: proposed }) => {
      client.setQueryData([ITINERARY_QUERY_KEY, selected.map((venue) => [venue.id, venue.longitude, venue.latitude])], data);
      setPlan(proposed);
      setError("");
    },
    onError: (issue) => { setError(formatTourError(issue)); },
    onSettled: () => { onBusyChange(false); },
  });
  const { mutate: mutateProposal } = proposal;
  const propose = useCallback(() => {
    mutateProposal({ ...tour, input: acceptedInput });
  }, [acceptedInput, mutateProposal, tour]);
  const proposedAutomatically = useRef(false);
  useEffect(() => {
    if (autoPropose && !proposedAutomatically.current) {
      proposedAutomatically.current = true;
      propose();
    }
  }, [autoPropose, propose]);
  const save = useMutation({
    mutationFn: (draft: ReturnType<typeof parseTourDraft>) => saveTour(tour.id, tour.version, draft),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: TOURS_QUERY_KEY });
      onClose();
    },
    onSettled: () => { onBusyChange(false); },
  });
  const updateEvent = (id: string, update: Partial<ItineraryEvent>) => {
    setPlan((previous) => {
      if (previous === undefined) return undefined;
      const events = previous.events.map((event) => event.id === id
        ? { ...(current?.events.find((item) => item.id === id) ?? event), ...update } : event);
      if (update.startsAt !== undefined) events.sort((left, right) => localEventDate(left).localeCompare(localEventDate(right)));
      return { ...previous, events };
    });
    setError("");
  };
  const moveToDate = (id: string, date: string) => {
    const active = current ?? plan;
    const event = active?.events.find((item) => item.id === id);
    if (event === undefined || active === undefined) { setError("The event could not be found."); return; }
    if (localEventDate(event) === date) return;
    if (event.booked && !window.confirm("This event is marked booked. Change it anyway?")) return;
    try {
      setPlan(moveItineraryEventToDate(active, id, date, tour.input.startDate, tour.input.endDate));
      setError("");
    } catch (issue) { setError(formatTourError(issue)); }
  };
  const addEvent = () => {
    if (plan === undefined || plan.events.length >= MAX_TOUR_DAYS) return;
    const last = plan.events[plan.events.length - 1];
    const date = addItineraryDays(localEventDate(last), 1);
    const time = localDateTimeInput(last).split("T")[1];
    try {
      const startsAt = parseLocalDateTime(`${date}T${time}`, last.timeZone);
      setPlan({ ...plan, events: [...plan.events, { ...last, id: crypto.randomUUID(), startsAt, booked: false }] });
      setError("");
    } catch (issue) {
      setError(formatTourError(issue));
    }
  };
  const removeEvent = (id: string) => {
    setPlan((previous) => previous === undefined || previous.events.length <= 1 ? previous : {
      ...previous, events: previous.events.filter((event) => event.id !== id),
    });
  };
  const savePlan = () => {
    try {
      if (current === undefined) throw new RangeError("Calculate all travel routes before saving.");
      const proposed = proposeItineraryRules(acceptedInput, current.events.length);
      if (proposed.changes.length > 0 && !window.confirm(`Apply these tour settings: ${proposed.changes.join(", ")}?`)) {
        setError("Confirm the proposed tour settings before saving.");
        return;
      }
      setAcceptedInput(proposed.input);
      const draft = parseTourDraft({
        input: proposed.input, dates: current.events.map(localEventDate), candidates, itinerary: current,
      });
      onBusyChange(true);
      save.mutate(draft);
      setError("");
    } catch (issue) {
      setError(formatTourError(issue));
    }
  };
  return {
    plan: current ?? plan, candidates, routing: current === undefined ? undefined : routing.data, routingPending: routing.isFetching,
    routingFailed: routing.isError,
    error: error || routingIssue || routing.error?.message || save.error?.message || "",
    busy: proposal.isPending || save.isPending, hasDraftChanges,
    proposing: proposal.isPending,
    propose,
    retryRouting: () => { void routing.refetch(); },
    updateEvent, moveToDate, addEvent, removeEvent, setPlan, savePlan, setError,
    canSave: current !== undefined && !routing.isFetching && !routing.isError && !proposal.isPending && !save.isPending,
  };
};
