"use client";

import { localDateTimeInput, parseLocalDateTime, type ItineraryEvent, type VenueCandidate } from "../business";
import { ISO_DATETIME_MINUTE_LENGTH, MAX_EVENT_DURATION_MINUTES, MIN_EVENT_DURATION_MINUTES } from "@/constants";

interface ItineraryEventCardProps {
  readonly event: ItineraryEvent;
  readonly index: number;
  readonly total: number;
  readonly candidates: readonly VenueCandidate[];
  readonly loading: boolean;
  readonly onUpdate: (update: Partial<ItineraryEvent>) => void;
  readonly onRemove: () => void;
  readonly onError: (message: string) => void;
}

export const ItineraryEventCard = ({
  event, index, total, candidates, loading, onUpdate, onRemove, onError,
}: ItineraryEventCardProps) => {
  const selected = candidates.find((candidate) => candidate.id === event.candidateId);
  const cities = [...new Map(candidates.map((candidate) => [candidate.cityId, candidate.city])).entries()];
  const confirmChange = () => !event.booked || window.confirm("This event is marked booked. Change it anyway?");
  const changeLocalTime = (input: HTMLInputElement) => {
    if (input.value === localDateTimeInput(event)) return;
    if (!confirmChange()) { input.value = localDateTimeInput(event); return; }
    try { onUpdate({ startsAt: parseLocalDateTime(input.value, event.timeZone) }); }
    catch (issue) {
      input.value = localDateTimeInput(event);
      onError(issue instanceof Error ? issue.message : "Invalid local event time.");
    }
  };
  const changeUtcTime = (input: HTMLInputElement) => {
    const previous = event.startsAt.slice(0, ISO_DATETIME_MINUTE_LENGTH);
    if (input.value === previous) return;
    if (!confirmChange()) { input.value = previous; return; }
    const date = new Date(`${input.value}Z`);
    if (Number.isNaN(date.getTime())) { input.value = previous; onError("Invalid UTC event time."); return; }
    onUpdate({ startsAt: date.toISOString() });
  };
  return (
    <article className="itinerary-event">
      <div className="itinerary-event-heading">
        <h3>Event {index + 1} {event.booked ? "· Booked" : "· Candidate"}</h3>
        <button type="button" className="tour-button-secondary" disabled={total <= 1} onClick={() => { if (confirmChange()) onRemove(); }}>Remove</button>
      </div>
      <label className="tour-label">City
        <select className="tour-input" value={selected?.cityId ?? ""} onChange={(change) => {
          const candidate = candidates.find((item) => item.cityId === change.target.value);
          if (candidate !== undefined && confirmChange()) onUpdate({ candidateId: candidate.id, booked: false });
        }}>
          {cities.map(([id, city]) => <option key={id} value={id}>{city}</option>)}
        </select>
      </label>
      <label className="tour-label">Venue
        <select className="tour-input" value={event.candidateId} onChange={(change) => {
          if (confirmChange()) onUpdate({ candidateId: change.target.value, booked: false });
        }}>
          {candidates.filter((candidate) => candidate.cityId === selected?.cityId).map((candidate) => <option key={candidate.id} value={candidate.id}>
            {candidate.name} · {candidate.city}
          </option>)}
        </select>
      </label>
      <div className="itinerary-fields">
        <label className="tour-label">Local start · {event.timeZone}
          <input key={`${event.id}-${event.startsAt}-${event.timeZone}`} className="tour-input" type="datetime-local"
            disabled={loading} defaultValue={localDateTimeInput(event)} onBlur={(change) => { changeLocalTime(change.currentTarget); }} />
        </label>
        <label className="tour-label">UTC start
          <input key={`${event.id}-${event.startsAt}`} className="tour-input" type="datetime-local"
            defaultValue={event.startsAt.slice(0, ISO_DATETIME_MINUTE_LENGTH)} onBlur={(change) => { changeUtcTime(change.currentTarget); }} />
        </label>
        <label className="tour-label">Show duration (minutes)
          <input className="tour-input" type="number" min={MIN_EVENT_DURATION_MINUTES} max={MAX_EVENT_DURATION_MINUTES}
            value={event.durationMinutes} onChange={(change) => { onUpdate({ durationMinutes: Number(change.target.value) }); }} />
        </label>
      </div>
      <label className="itinerary-booked"><input type="checkbox" checked={event.booked}
        onChange={(change) => { onUpdate({ booked: change.target.checked }); }} /> Mark as booked</label>
      <p className="field-hint">Booked is a manual confirmation; RiffRoute does not make reservations.</p>
    </article>
  );
};
