import { eachDayOfInterval, format, parseISO } from "date-fns";
import { FORM_DATE_FORMAT } from "@/constants";
import { localDateTimeInput, localEventDate, type Itinerary, type ItineraryEvent } from "./itinerary";
import { parseLocalDateTime } from "./itineraryDisplay";

export const itineraryCalendarMonths = (startDate: string, endDate: string) => {
  const months = new Map<string, { label: string; days: string[] }>();
  for (const date of eachDayOfInterval({ start: parseISO(startDate), end: parseISO(endDate) })) {
    const key = format(date, "yyyy-MM");
    const month = months.get(key) ?? { label: format(date, "MMMM yyyy"), days: [] };
    month.days.push(format(date, FORM_DATE_FORMAT));
    months.set(key, month);
  }
  return [...months.values()];
};

export const moveItineraryEventToDate = (
  plan: Itinerary, id: string, date: string, startDate: string, endDate: string,
): Itinerary => {
  const event = plan.events.find((item) => item.id === id);
  if (event === undefined) throw new RangeError("The event could not be found.");
  if (date < startDate || date > endDate) throw new RangeError("Choose a date within the tour range.");
  if (plan.events.some((item) => item.id !== id && localEventDate(item) === date)) {
    throw new RangeError("There is already an event on this date.");
  }
  const localTime = localDateTimeInput(event).split("T")[1];
  const startsAt = parseLocalDateTime(`${date}T${localTime}`, event.timeZone);
  const events = plan.events.map((item): ItineraryEvent => item.id === id ? { ...item, startsAt } : item);
  events.sort((left, right) => localEventDate(left).localeCompare(localEventDate(right)));
  return { ...plan, events };
};
