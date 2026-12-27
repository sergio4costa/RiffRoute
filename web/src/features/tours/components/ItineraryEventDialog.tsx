"use client";

import { useEffect, useRef } from "react";
import type { Itinerary, ItineraryEvent, VenueCandidate } from "../business";
import { ItineraryEventCard } from "./ItineraryEventCard";
import { ItineraryLegCard } from "./ItineraryLegCard";

interface ItineraryEventDialogProps {
  readonly plan: Itinerary;
  readonly index: number;
  readonly candidates: readonly VenueCandidate[];
  readonly venues: readonly VenueCandidate[];
  readonly loading: boolean;
  readonly routesReady: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onUpdate: (update: Partial<ItineraryEvent>) => void;
  readonly onRemove: () => void;
  readonly onError: (message: string) => void;
  readonly onModeChange: (mode: Itinerary["legs"][number]["mode"]) => void;
}

export const ItineraryEventDialog = ({
  plan, index, candidates, venues, loading, routesReady, error, onClose, onUpdate, onRemove, onError, onModeChange,
}: ItineraryEventDialogProps) => {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (previous instanceof HTMLElement) (document.getElementById(previous.id) ?? previous).focus();
    };
  }, []);
  const leg = plan.legs[index - 1];
  return (
    <dialog ref={dialog} className="itinerary-dialog" aria-label="Edit event" onCancel={(event) => {
      event.preventDefault(); onClose();
    }}>
      <div className="itinerary-dialog-header"><div><p className="eyebrow">TOUR EVENT</p><h2>Edit event</h2></div>
        <button type="button" className="tour-button-secondary" onClick={onClose}>Close</button></div>
      <p className="field-hint">Changes remain in your draft until you save the tour plan.</p>
      {error !== "" && <p role="alert" className="field-error">{error}</p>}
      <ItineraryEventCard event={plan.events[index]} index={index} total={plan.events.length} candidates={candidates}
        loading={loading} onUpdate={onUpdate} onRemove={onRemove} onError={onError} />
      {routesReady && index === 0 && <p className="field-hint">This is the first stop; there is no previous event.</p>}
      {routesReady && leg !== undefined && <ItineraryLegCard leg={leg} origin={venues[index - 1]} destination={venues[index]}
        overheadMinutes={plan.flightOverheadMinutes} onModeChange={onModeChange} />}
    </dialog>
  );
};
