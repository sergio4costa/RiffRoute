"use client";

import { ArrowLeft, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { itineraryVenues, type TourRecord } from "../business";
import { useItinerary } from "../hooks";
import { ESTIMATED_FLIGHT_KILOMETERS_PER_HOUR, ICON_SIZE, MAX_FLIGHT_OVERHEAD_MINUTES, MAX_TOUR_DAYS } from "@/constants";
import { ItineraryMap } from "./ItineraryMap";
import { ItineraryCalendar } from "./ItineraryCalendar";
import { ItineraryEventDialog } from "./ItineraryEventDialog";

interface ItineraryPlannerProps {
  readonly tour: TourRecord;
  readonly onClose: () => void;
  readonly onEditCandidates: () => void;
  readonly onBusyChange: (busy: boolean) => void;
  readonly autoPropose: boolean;
  readonly hasUnsavedTourChanges?: boolean;
}

export const ItineraryPlanner = ({ tour, onClose, onEditCandidates, onBusyChange, autoPropose, hasUnsavedTourChanges }: ItineraryPlannerProps) => {
  const planner = useItinerary(tour, onClose, onBusyChange, autoPropose, hasUnsavedTourChanges);
  const [selectedEventId, setSelectedEventId] = useState<string>();
  const plan = planner.plan;
  const venues = plan === undefined ? [] : itineraryVenues(plan, planner.candidates);
  const selectedIndex = plan?.events.findIndex((event) => event.id === selectedEventId) ?? -1;
  return (
    <div className="creation-page">
      <button className="back-link" type="button" onClick={() => {
        if ((plan === undefined && !planner.hasDraftChanges) || window.confirm("Leave the planner? Unsaved itinerary changes will be lost.")) onClose();
      }} disabled={planner.busy}>
        <ArrowLeft size={ICON_SIZE.navigation} /> Back to dashboard
      </button>
      <div className="creation-heading"><h1>{tour.input.name} · Tour plan</h1>
        <p>Review and adjust your events, travel and bookings.</p></div>
      <div className="itinerary-toolbar">
        <button className="tour-button-secondary" type="button" onClick={() => {
          if ((plan === undefined && !planner.hasDraftChanges) || window.confirm("Edit candidates? Unsaved itinerary changes will be lost.")) onEditCandidates();
        }} disabled={planner.busy}>Edit cities &amp; candidates</button>
        <button className="tour-button-secondary" type="button" disabled={planner.busy} onClick={() => {
          if (plan === undefined || window.confirm("Replace this itinerary? Unsaved edits and booking marks will be lost.")) planner.propose();
        }}>{planner.proposing ? "Calculating..." : plan === undefined ? "Create itinerary" : "Regenerate itinerary"}</button>
      </div>
      <p className="field-hint">The proposal groups cities and uses approximate flight times; adjust venues, dates and travel as needed.</p>
      <p className="field-hint">Air estimates use {ESTIMATED_FLIGHT_KILOMETERS_PER_HOUR} km/h direct plus the additional time below; no flights are searched.</p>
      {planner.error !== "" && <p role="alert" className="field-error">{planner.error}</p>}
      {planner.proposing && <p role="status" className="panel-message loading-message">
        <LoaderCircle className="loading-spinner" size={ICON_SIZE.panel} aria-hidden="true" />
        Building your itinerary and calculating travel...
      </p>}
      {plan === undefined && !planner.proposing && planner.error === "" && (
        <p className="panel-message">Select at least one candidate per city, then create the itinerary.</p>
      )}
      {plan !== undefined && (
        <>
          <label className="tour-label itinerary-overhead">Additional air travel time (minutes)
            <input className="tour-input" type="number" min={0} max={MAX_FLIGHT_OVERHEAD_MINUTES}
              value={plan.flightOverheadMinutes} onChange={(event) => {
                planner.setPlan({ ...plan, flightOverheadMinutes: Number(event.target.value) });
              }} />
          </label>
          {planner.routingPending && <p role="status" className="panel-message loading-message">
            <LoaderCircle className="loading-spinner" size={ICON_SIZE.panel} aria-hidden="true" />
            Calculating road routes and local time zones...
          </p>}
          {!planner.routingPending && (planner.routing === undefined || planner.routingFailed) && <button className="tour-button-secondary"
            type="button" onClick={planner.retryRouting}>Retry route calculation</button>}
          <div className="itinerary-layout">
            <ItineraryCalendar startDate={tour.input.startDate} endDate={tour.input.endDate} plan={plan} venues={venues}
              onSelect={setSelectedEventId} onMove={planner.moveToDate} />
            {planner.routing !== undefined && !planner.routingPending && !planner.routingFailed && <ItineraryMap plan={plan} venues={venues} routing={planner.routing}
              onSelectEvent={setSelectedEventId} />}
          </div>
          {selectedIndex >= 0 && <ItineraryEventDialog plan={plan} index={selectedIndex} candidates={planner.candidates}
            venues={venues} loading={planner.routingPending} routesReady={planner.routing !== undefined && !planner.routingPending && !planner.routingFailed}
            error={planner.error}
            onClose={() => { setSelectedEventId(undefined); }}
            onUpdate={(update) => { planner.updateEvent(plan.events[selectedIndex].id, update); }}
            onRemove={() => { planner.removeEvent(plan.events[selectedIndex].id); setSelectedEventId(undefined); }}
            onError={planner.setError} onModeChange={(mode) => {
              planner.setPlan({ ...plan, legs: plan.legs.map((leg, index) => index === selectedIndex - 1 ? { ...leg, mode } : leg) });
            }} />}
          <div className="itinerary-footer">
            <button className="tour-button-secondary" type="button" onClick={planner.addEvent}
              disabled={plan.events.length >= MAX_TOUR_DAYS}>Add event</button>
            <button className="tour-button create-submit" type="button" onClick={planner.savePlan} disabled={!planner.canSave}>
              {planner.busy ? "Saving..." : "Save tour plan"}
            </button>
          </div>
        </>
      )}
      <p className="privacy-note">Shared demo: everyone can see and edit these tours. Please do not add private information.</p>
    </div>
  );
};
