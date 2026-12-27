"use client";

import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { estimateEventCount, minimumRestDays, type TourRecord } from "../business";
import {
  DEFAULT_MAX_CAPACITY, DEFAULT_MIN_CAPACITY, INITIAL_ESTIMATE_CONSECUTIVE_EVENTS, INITIAL_ESTIMATE_REST_DAYS,
  MAX_CONSECUTIVE_EVENTS, MIN_CAPACITY_SLIDER_LIMIT, MIN_CONSECUTIVE_EVENTS,
} from "@/constants";

export const useTourSettings = (tour: TourRecord | undefined, range: DateRange | undefined) => {
  const input = tour?.input;
  const [minimum, setMinimum] = useState(String(input?.venueCapacityRange.min ?? DEFAULT_MIN_CAPACITY));
  const [maximum, setMaximum] = useState(String(input?.venueCapacityRange.max ?? DEFAULT_MAX_CAPACITY));
  const [desired, setDesired] = useState<string | undefined>(() => input === undefined ? undefined : String(input.desiredEvents));
  const [consecutive, setConsecutive] = useState<string | undefined>(() => input === undefined ? undefined : String(input.consecutiveEvents));
  const [rest, setRest] = useState(String(input?.restDays ?? INITIAL_ESTIMATE_REST_DAYS));
  const estimate = estimateEventCount(range?.from, range?.to, Number(consecutive ?? INITIAL_ESTIMATE_CONSECUTIVE_EVENTS), Number(rest));
  const desiredValue = desired ?? (estimate === undefined ? "" : String(estimate));
  const desiredNumber = Number(desiredValue);
  const consecutiveLimit = desiredNumber >= MIN_CONSECUTIVE_EVENTS
    ? Math.min(MAX_CONSECUTIVE_EVENTS, desiredNumber) : MAX_CONSECUTIVE_EVENTS;
  const consecutiveValue = consecutive === undefined
    ? (desiredNumber >= MIN_CONSECUTIVE_EVENTS ? String(Math.min(INITIAL_ESTIMATE_CONSECUTIVE_EVENTS, consecutiveLimit)) : "")
    : desired === undefined && consecutive !== "" && desiredNumber >= MIN_CONSECUTIVE_EVENTS
      ? String(Math.min(Number(consecutive), consecutiveLimit)) : consecutive;
  const restMinimum = minimumRestDays(Number(consecutiveValue) || MIN_CONSECUTIVE_EVENTS);
  const sliderLimit = Math.max(MIN_CAPACITY_SLIDER_LIMIT, Number(minimum) || 0, Number(maximum) || 0);

  const changeDesired = (value: string) => {
    setDesired(value);
    const count = Number(value);
    if (Number.isInteger(count) && count >= MIN_CONSECUTIVE_EVENTS) {
      const next = Math.min(MAX_CONSECUTIVE_EVENTS, count);
      setConsecutive(String(next));
      setRest((previous) => String(Math.max(Number(previous), minimumRestDays(next))));
    }
  };
  const changeConsecutive = (value: string) => {
    setConsecutive(value);
    const nextMinimum = minimumRestDays(Number(value) || MIN_CONSECUTIVE_EVENTS);
    setRest((previous) => String(Math.max(Number(previous), nextMinimum)));
  };
  return {
    minimum, maximum, setMinimum, setMaximum, sliderLimit,
    desired: desiredValue, changeDesired, consecutive: consecutiveValue, consecutiveLimit, changeConsecutive,
    rest, restMinimum, changeRest: setRest,
  };
};
