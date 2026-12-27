import { z } from "zod";
import { eventStartInZone } from "./itineraryProposal";
import { localDateTimeInput } from "./itinerary";

const localInputSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

export const parseLocalDateTime = (value: string, timeZone: string): string => {
  const valid = localInputSchema.parse(value);
  const [date, time] = valid.split("T");
  const startsAt = eventStartInZone(date, time, timeZone);
  const roundTrip = localDateTimeInput({ startsAt, timeZone });
  if (roundTrip !== valid) throw new RangeError("The chosen local time does not exist due to a time change.");
  return startsAt;
};
