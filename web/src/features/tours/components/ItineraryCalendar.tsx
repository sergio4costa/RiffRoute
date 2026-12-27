"use client";

import { format, parseISO } from "date-fns";
import { itineraryCalendarMonths, localEventDate, type Itinerary, type VenueCandidate } from "../business";
import { ITINERARY_DRAG_TYPE, ITINERARY_WEEKDAYS } from "@/constants";

interface ItineraryCalendarProps {
  readonly startDate: string;
  readonly endDate: string;
  readonly plan: Itinerary;
  readonly venues: readonly VenueCandidate[];
  readonly onSelect: (id: string) => void;
  readonly onMove: (id: string, date: string) => void;
}

export const ItineraryCalendar = ({ startDate, endDate, plan, venues, onSelect, onMove }: ItineraryCalendarProps) => {
  const events = new Map<string, { event: Itinerary["events"][number]; venue: VenueCandidate }[]>();
  for (const [index, event] of plan.events.entries()) {
    const date = localEventDate(event);
    const items = events.get(date) ?? [];
    items.push({ event, venue: venues[index] });
    events.set(date, items);
  }
  const outsideRange = [...events.entries()].filter(([date]) => date < startDate || date > endDate);
  return (
    <section className="itinerary-calendar" aria-labelledby="itinerary-calendar-heading">
      <div className="itinerary-calendar-heading">
        <div><p className="eyebrow">YOUR TOUR, DAY BY DAY</p><h2 id="itinerary-calendar-heading">Tour calendar</h2>
          <p>Drag an event to a new date, or open it to edit all details.</p></div>
        <span className="itinerary-calendar-count">{plan.events.length} events</span>
      </div>
      {outsideRange.length > 0 && <div className="itinerary-outside-range">
        <p className="field-error">These events are outside the tour dates. Open them to choose a date in the tour.</p>
        {outsideRange.flatMap(([date, items]) => items.map(({ event, venue }) => (
          <button key={event.id} type="button" className="tour-button-secondary" onClick={() => { onSelect(event.id); }}>
            {date} · {venue.name} · {venue.city}
          </button>
        )))}
      </div>}
      <div className="itinerary-calendar-scroll">
        {itineraryCalendarMonths(startDate, endDate).map((month) => (
          <section key={month.label} className="itinerary-month" aria-label={month.label}>
            <h3>{month.label}</h3>
            <div className="itinerary-calendar-grid">
              {ITINERARY_WEEKDAYS.map((day) => <div key={day} className="itinerary-weekday">{day}</div>)}
              {[...Array.from({ length: parseISO(month.days[0]).getDay() }).keys()].map((index) => (
                <div key={`empty-${index}`} className="itinerary-calendar-empty" aria-hidden="true" />
              ))}
              {month.days.map((date) => {
                const items = events.get(date) ?? [];
                return (
                  <div key={date} className="itinerary-calendar-day" role="group"
                    aria-label={format(parseISO(date), "MMMM d, yyyy")}
                    onDragOver={(event) => { event.preventDefault(); }}
                    onDrop={(event) => {
                      event.preventDefault();
                      onMove(event.dataTransfer.getData(ITINERARY_DRAG_TYPE), date);
                    }}>
                    <span className="itinerary-day-number">{format(parseISO(date), "d")}</span>
                    {items.map((item) => <button type="button" key={item.event.id} id={`itinerary-event-${item.event.id}`}
                      className={`itinerary-calendar-event ${item.event.booked ? "is-booked" : "is-candidate"}`}
                      draggable onDragStart={(event) => { event.dataTransfer.setData(ITINERARY_DRAG_TYPE, item.event.id); }}
                      onClick={() => { onSelect(item.event.id); }}>
                      <span className="itinerary-event-status">{item.event.booked ? "Booked" : "Candidate"}</span>
                      <strong>{item.venue.name}</strong><span>{item.venue.city}</span>
                    </button>)}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </section>
  );
};
