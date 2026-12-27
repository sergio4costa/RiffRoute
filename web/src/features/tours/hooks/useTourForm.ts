"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent, type SyntheticEvent } from "react";
import { z } from "zod";
import type { DateRange } from "react-day-picker";
import { format, parseISO } from "date-fns";
import { formatTourError, parseTourDraft, type TourInput, type TourRecord, type VenueCandidate } from "../business";
import { saveTour } from "../services";
import { FORM_DATE_FORMAT, NEW_TOUR_VERSION, TOUR_FORM_FIELD, TOURS_QUERY_KEY } from "@/constants";

export const useTourForm = (tour: TourRecord | undefined, area: TourInput["area"], candidates: VenueCandidate[], onSaved: (record: TourRecord) => void, onBusyChange: (busy: boolean) => void, onDraft?: (record: TourRecord) => void) => {
  const formRef = useRef<HTMLFormElement>(null);
  const [id] = useState(() => tour?.id ?? crypto.randomUUID());
  const [dates, setDates] = useState<string[]>(tour?.dates ?? []);
  const [range, setRange] = useState<DateRange | undefined>(() => tour === undefined ? undefined : {
    from: parseISO(tour.input.startDate), to: parseISO(tour.input.endDate),
  });
  const [error, setError] = useState("");
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (draft: ReturnType<typeof parseTourDraft>) => saveTour(id, tour?.version ?? NEW_TOUR_VERSION, draft),
    onSuccess: async (record) => {
      await client.invalidateQueries({ queryKey: TOURS_QUERY_KEY });
      onSaved(record);
    },
    onSettled: () => { onBusyChange(false); },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const input = readInput(formRef.current, area, range);
      if (onDraft !== undefined && tour !== undefined) {
        const draft = parseTourDraft({ input, dates: [], candidates });
        onDraft({ ...tour, input: draft.input, candidates: draft.candidates });
        return;
      }
      const draft = parseTourDraft({
        input, dates, candidates, ...(tour?.itinerary === undefined ? {} : { itinerary: tour.itinerary }),
      });
      onBusyChange(true);
      mutation.mutate(draft);
      setError("");
    } catch (issue) {
      setError(formatTourError(issue));
    }
  };

  const setDate = (index: number, date: string) => {
    setDates((previous) => previous.map((current, position) => position === index ? date : current));
  };
  return {
    formRef, dates, error: error || mutation.error?.message || "",
    openConfigurationOnInvalid: (event: SyntheticEvent<HTMLDetailsElement>) => { event.currentTarget.open = true; },
    busy: mutation.isPending, submit, setDate, range, setRange,
  };
};

const readInput = (form: HTMLFormElement | null, area: TourInput["area"], range: DateRange | undefined): unknown => {
  if (form === null) throw new Error("The form is unavailable.");
  const data = new FormData(form);
  const text = (name: string) => z.string().parse(data.get(name)).trim();
  const optionalNumber = (name: string) => {
    const value = text(name);
    return value === "" ? undefined : Number(value);
  };
  return {
    name: text(TOUR_FORM_FIELD.name),
    startDate: range?.from === undefined ? "" : format(range.from, FORM_DATE_FORMAT),
    endDate: range?.to === undefined ? "" : format(range.to, FORM_DATE_FORMAT),
    area,
    venueCapacityRange: { min: optionalNumber(TOUR_FORM_FIELD.minimumCapacity), max: optionalNumber(TOUR_FORM_FIELD.maximumCapacity) },
    desiredEvents: optionalNumber(TOUR_FORM_FIELD.desiredEvents),
    consecutiveEvents: optionalNumber(TOUR_FORM_FIELD.consecutiveEvents), restDays: optionalNumber(TOUR_FORM_FIELD.restDays),
  };
};

