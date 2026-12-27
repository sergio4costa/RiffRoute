"use client";

import type { useTourSettings } from "../hooks";
import { MAX_TOUR_DAYS, MAX_VENUE_CAPACITY, MIN_CONSECUTIVE_EVENTS, MIN_EVENT_COUNT, MIN_VENUE_CAPACITY, TOUR_FORM_FIELD } from "@/constants";

interface TourFieldsProps {
  readonly settings: ReturnType<typeof useTourSettings>;
}

export const TourFields = ({ settings }: TourFieldsProps) => {
  return (
    <section className="form-section" aria-labelledby="tour-settings-heading">
      <div className="form-section-heading"><h2 id="tour-settings-heading">Fine-tune your tour</h2>
        <p>Choose your venue capacity range and event rhythm.</p></div>
      <div>
        <p className="field-title">Venue capacity <span>Required</span></p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="tour-label">Minimum capacity
            <input className="tour-input" name={TOUR_FORM_FIELD.minimumCapacity} type="number" min={MIN_VENUE_CAPACITY} max={MAX_VENUE_CAPACITY} required
              value={settings.minimum} onChange={(event) => { settings.setMinimum(event.target.value); }} />
            <input aria-label="Minimum capacity slider" type="range" min={MIN_VENUE_CAPACITY} max={settings.sliderLimit}
              value={Math.max(MIN_VENUE_CAPACITY, Number(settings.minimum) || MIN_VENUE_CAPACITY)} onChange={(event) => { settings.setMinimum(event.target.value); }} />
          </label>
          <label className="tour-label">Maximum capacity
            <input className="tour-input" name={TOUR_FORM_FIELD.maximumCapacity} type="number" min={MIN_VENUE_CAPACITY} max={MAX_VENUE_CAPACITY} required
              value={settings.maximum} onChange={(event) => { settings.setMaximum(event.target.value); }} />
            <input aria-label="Maximum capacity slider" type="range" min={MIN_VENUE_CAPACITY} max={settings.sliderLimit}
              value={Math.max(MIN_VENUE_CAPACITY, Number(settings.maximum) || MIN_VENUE_CAPACITY)} onChange={(event) => { settings.setMaximum(event.target.value); }} />
          </label>
        </div>
        <p className="field-hint">Venues with unknown capacity are included below. Verify capacity directly with each venue.</p>
      </div>
      <label className="tour-label">Number of events
        <input className="tour-input" name={TOUR_FORM_FIELD.desiredEvents} type="number" min={MIN_EVENT_COUNT} max={MAX_TOUR_DAYS}
          required value={settings.desired} onChange={(event) => { settings.changeDesired(event.target.value); }} />
      </label>
      <p className="field-hint">Initially estimated from the date range and event rhythm; you can change it.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="tour-label">Maximum consecutive events
          <input className="tour-input" name={TOUR_FORM_FIELD.consecutiveEvents} type="number" min={MIN_CONSECUTIVE_EVENTS} max={settings.consecutiveLimit} required value={settings.consecutive}
            onChange={(event) => { settings.changeConsecutive(event.target.value); }} />
        </label>
        <label className="tour-label">Rest days between runs
          <input className="tour-input" name={TOUR_FORM_FIELD.restDays} type="number" min={settings.restMinimum} max={MAX_TOUR_DAYS} required value={settings.rest}
            onChange={(event) => { settings.changeRest(event.target.value); }} />
        </label>
      </div>
      <p className="field-hint">Dates are assigned later. Existing dates are retained until you edit them.</p>
    </section>
  );
};
