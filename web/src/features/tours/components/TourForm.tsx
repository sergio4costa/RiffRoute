"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { useMemo, type RefObject } from "react";
import type { TourRecord, Venue } from "../business";
import { useGeography, useTourForm, useTourSettings, useUnsavedTourChanges, useVenueCandidates, useVenues } from "../hooks";
import { AreaSelector } from "./AreaSelector";
import { DateRangeField } from "./DateRangeField";
import { TourFields } from "./TourFields";
import { TourMap } from "./TourMap";
import { VenueResults } from "./VenueResults";
import { EXPLORER_PANELS, ICON_SIZE, MAX_TOUR_NAME_LENGTH, TOUR_FORM_FIELD } from "@/constants";

interface TourFormProps {
  readonly tour: TourRecord | undefined;
  readonly onClose: () => void;
  readonly onSaved: (tour: TourRecord) => void;
  readonly onBusyChange: (busy: boolean) => void;
  readonly onDraft?: (tour: TourRecord) => void;
  readonly guardRef: RefObject<(() => boolean) | null>;
  readonly hasUnsavedTourChanges?: boolean;
}

export const TourForm = ({ tour, onClose, onSaved, onBusyChange, onDraft, guardRef, hasUnsavedTourChanges }: TourFormProps) => {
  const selected = useVenueCandidates(tour);
  const geography = useGeography(tour?.input.area, selected.candidates);
  const { formRef, dates, error, busy, submit, setDate, range, setRange, openConfigurationOnInvalid } =
    useTourForm(tour, geography.area, selected.candidates, onSaved, onBusyChange, onDraft);
  const settings = useTourSettings(tour, range);
  const onFormChange = useUnsavedTourChanges(formRef, geography.area, dates, range, selected.candidates, guardRef, hasUnsavedTourChanges);
  const venues = useVenues(geography.area, geography.selectedState);
  const bookedVenueIds = useMemo(() => tour?.itinerary?.events.filter((event) => event.booked)
    .map((event) => event.candidateId) ?? [], [tour]);
  const toggleCandidate = (venue: Venue) => {
    if (selected.candidates.some((candidate) => candidate.id === venue.id)) {
      selected.remove(venue.id);
      venues.clearCandidateError();
      return;
    }
    const city = venues.cityForVenue(venue);
    if (city !== undefined && geography.addLocation(city)) {
      selected.add(venue, city);
      venues.showVenueOnMap(venue);
    }
  };
  return (
    <div className="creation-page">
      <button className="back-link" type="button" onClick={() => { if (guardRef.current?.() !== false) onClose(); }} disabled={busy}><ArrowLeft size={ICON_SIZE.navigation} /> Back to dashboard</button>
      <div className="creation-heading">
        <h1>{tour === undefined ? "Create tour" : "Edit tour"}</h1>
        <p>Choose your area, add cities, and explore their venues.</p>
      </div>
        <form ref={formRef} onSubmit={submit} onChange={onFormChange} className="creation-form">
          <div className="tour-toolbar">
          <section className="form-section" aria-labelledby="tour-details-heading">
            <div className="form-section-heading"><h2 id="tour-details-heading">Tour details</h2></div>
            <label className="tour-label"><span className="field-title">What’s the tour called? <span>Required</span></span>
              <input className="tour-input" name={TOUR_FORM_FIELD.name} required maxLength={MAX_TOUR_NAME_LENGTH} defaultValue={tour?.input.name} placeholder="Enter tour name" />
            </label>
            <DateRangeField range={range} onChange={setRange} />
          </section>
          <details className="advanced-settings tour-configuration" onInvalid={openConfigurationOnInvalid}>
            <summary>Tour configuration <span>Capacity &amp; event rhythm</span></summary>
            <TourFields settings={settings} />
          </details>
          </div>
          {dates.length > 0 && tour?.itinerary === undefined && (
            <details className="advanced-settings">
              <summary>Adjust proposed dates <span>{dates.length} events</span></summary>
              <p className="field-hint">These are suggestions, not bookings.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {dates.map((date, index) => (
                  <label className="tour-label" key={index}>Event {index + 1}
                    <input className="tour-input" type="date" value={date} onChange={(event) => { setDate(index, event.target.value); }} />
                  </label>
                ))}
              </div>
            </details>
          )}
          <nav className="explorer-navigation" aria-label="Explorer panels">
            {EXPLORER_PANELS.map((panel) => <button type="button" key={panel.value} aria-pressed={venues.panel === panel.value}
              onClick={() => { venues.setPanel(panel.value); }}>{panel.label}</button>)}
          </nav>
          <div className="venue-explorer" data-panel={venues.panel}>
            <aside className="explorer-cities" aria-label="Area and cities">
              <section className="form-section"><AreaSelector geography={geography} /></section>
              <nav className="city-venue-navigation" aria-label="Venues by city">
                <h2>{venues.suggesting ? "Preview suggested cities" : "Explore your cities"}</h2>
                <p className="field-hint">Choose one or more cities to see their venues and map markers.</p>
                {venues.cities.map((city) => <button type="button" key={city.id} aria-pressed={venues.activeCities.some((selected) => selected.id === city.id)}
                  onClick={() => { venues.chooseCity(city.id); }}>Venues in {city.label}</button>)}
              </nav>
            </aside>
            <TourMap state={venues.activeCities.length === 0 ? geography.selectedState : undefined}
              locations={venues.activeCities.length === 0 ? geography.locations : venues.activeCities}
              cityCount={geography.cityNames.length}
              focusedVenue={venues.focusedLocation} venues={venues.mapVenues} onSelectVenue={venues.focusVenue}
              activeCities={venues.activeCities} candidates={selected.candidates} panel={venues.panel}
              bookedVenueIds={bookedVenueIds} />
            <VenueResults key={`${venues.selectedVenue?.id}-${venues.currentPage}`}
              discovery={venues} minimumCapacity={settings.minimum} maximumCapacity={settings.maximum}
              candidates={selected.candidates} onToggleCandidate={toggleCandidate} />
          </div>
          <section className="form-section" aria-labelledby="selected-candidates-heading">
            <div className="form-section-heading">
              <h2 id="selected-candidates-heading">Selected venue candidates ({selected.candidates.length})</h2>
              <p>These are candidates, not bookings. Dates will be planned later.</p>
            </div>
            {geography.selectionError !== "" && <p role="alert" className="field-error">{geography.selectionError}</p>}
            {selected.error !== "" && <p role="alert" className="field-error">{selected.error}</p>}
            {selected.candidates.length === 0 ? <p className="field-hint">No venues selected yet.</p> :
              <ul className="city-chips">{selected.candidates.map((candidate) => <li key={candidate.id}>
                {candidate.name} · {candidate.city}
                <button type="button" aria-label={`Remove ${candidate.name} from candidates`}
                  onClick={() => { selected.remove(candidate.id); }}>×</button>
              </li>)}</ul>}
          </section>
          {error !== "" && <p role="alert" className="field-error">{error}</p>}
          {onDraft !== undefined && <p className="field-hint">Changes remain unsaved until you save the tour plan.</p>}
          <button className="tour-button create-submit" type="submit" disabled={busy || geography.citySelectionPending}>
            {busy ? "Saving..." : tour === undefined ? "Create my tour" : onDraft === undefined ? "Save changes" : "Continue to tour plan"} <ArrowRight size={ICON_SIZE.navigation} />
          </button>
          <p className="privacy-note">Shared demo: everyone can see and edit these tours. Please do not add private information.</p>
        </form>
    </div>
  );
};
