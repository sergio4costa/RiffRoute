"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { DateRange } from "react-day-picker";
import type { TourInput, VenueCandidate } from "../business";
import { useBeforeUnload } from "./useBeforeUnload";

export const useUnsavedTourChanges = (
  formRef: RefObject<HTMLFormElement | null>, area: TourInput["area"], dates: readonly string[],
  range: DateRange | undefined, candidates: readonly VenueCandidate[], guardRef: RefObject<(() => boolean) | null>,
  hasUnsavedTourChanges = false,
) => {
  const baseline = useRef<string | undefined>(undefined);
  const [, refresh] = useState(0);
  const snapshot = () => JSON.stringify({
    fields: formRef.current === null ? [] : [...new FormData(formRef.current).entries()],
    area, dates, range, candidates,
  });
  const changed = () => hasUnsavedTourChanges || (baseline.current !== undefined && snapshot() !== baseline.current);
  useBeforeUnload(changed);
  useEffect(() => {
    baseline.current ??= snapshot();
    guardRef.current = () => !changed() || window.confirm("Leave this form? Unsaved tour changes will be lost.");
    return () => {
      guardRef.current = null;
    };
  });
  return () => { refresh((previous) => previous + 1); };
};
