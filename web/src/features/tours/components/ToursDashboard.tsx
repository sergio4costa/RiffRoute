"use client";

import { format, parseISO } from "date-fns";
import { Pencil, Plus, Route, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { TourRecord } from "../business";
import { useTours } from "../hooks";
import { TourForm } from "./TourForm";
import { WorkspaceLayout } from "./WorkspaceLayout";
import { ItineraryPlanner } from "./ItineraryPlanner";
import { DISPLAY_DATE_FORMAT, ICON_SIZE, NEW_TOUR_EDITOR_STATE } from "@/constants";

export const ToursDashboard = () => {
  const { data, error, isPending, fetchNextPage, hasNextPage, isFetchingNextPage, editing, setEditing, saving, setSaving,
    deletionError, deleting, requestDeletion } = useTours();
  const tours = data?.pages.flatMap((page) => page.tours) ?? [];
  const [planning, setPlanning] = useState<TourRecord>();
  const [returnToPlan, setReturnToPlan] = useState(false);
  const [hasUnsavedTourChanges, setHasUnsavedTourChanges] = useState(false);
  const formGuard = useRef<(() => boolean) | null>(null);
  return (
    <WorkspaceLayout saving={saving} onTours={() => {
      if (planning !== undefined && !window.confirm("Leave the planner? Unsaved itinerary changes will be lost.")) return;
      if (editing !== undefined && formGuard.current?.() === false) return;
      setEditing(undefined); setPlanning(undefined); setReturnToPlan(false); setHasUnsavedTourChanges(false);
    }}>
    {planning !== undefined ? (
      <ItineraryPlanner key={`${planning.id}-${planning.version}`} tour={planning}
        onClose={() => { setPlanning(undefined); setHasUnsavedTourChanges(false); }} onEditCandidates={() => { setReturnToPlan(true); setEditing(planning); setPlanning(undefined); }}
        onBusyChange={setSaving} autoPropose={planning.itinerary === undefined} hasUnsavedTourChanges={hasUnsavedTourChanges} />
    ) : editing !== undefined ? (
      <TourForm key={editing === NEW_TOUR_EDITOR_STATE ? NEW_TOUR_EDITOR_STATE : editing.id} tour={editing === NEW_TOUR_EDITOR_STATE ? undefined : editing}
        guardRef={formGuard} hasUnsavedTourChanges={hasUnsavedTourChanges}
        onClose={() => { setEditing(undefined); setReturnToPlan(false); setHasUnsavedTourChanges(false); }} onSaved={(record) => {
          if (editing === NEW_TOUR_EDITOR_STATE || returnToPlan) {
            setPlanning(record);
          }
          setEditing(undefined); setReturnToPlan(false);
        }} onBusyChange={setSaving}
        onDraft={editing !== NEW_TOUR_EDITOR_STATE && editing.itinerary !== undefined ? (record) => {
          setHasUnsavedTourChanges((previous) => previous || JSON.stringify(record.input) !== JSON.stringify(editing.input)
            || JSON.stringify(record.candidates) !== JSON.stringify(editing.candidates));
          setPlanning(record); setEditing(undefined); setReturnToPlan(false);
        } : undefined} />
    ) : (
    <section className="dashboard" aria-labelledby="tours-heading">
      <div className="dashboard-heading">
        <div><h1 id="tours-heading">Tours</h1>
          <p>Plan and manage your tours in one place.</p></div>
        <button className="tour-button" type="button" onClick={() => { setEditing(NEW_TOUR_EDITOR_STATE); }}><Plus size={ICON_SIZE.action} /> Create tour</button>
      </div>
      <p className="privacy-note">Shared demo: everyone can see and edit these tours. Please do not add private information.</p>
      <div className="workspace-panel">
        <div className="panel-heading"><div><h2>Tour plans</h2><p>Dates and event proposals for your tours</p></div></div>
        {isPending && <p className="panel-message">Loading tours...</p>}
        {error !== null && <p className="panel-message field-error" role="alert">Unable to load tours: {error.message}</p>}
        {deletionError !== null && <p className="panel-message field-error" role="alert">Unable to delete tour: {deletionError.message}</p>}
        {data !== undefined && tours.length === 0 && (
          <div className="empty-dashboard"><span className="empty-icon"><Route size={ICON_SIZE.panel} aria-hidden="true" /></span>
            <h3>No tours yet</h3><p>Create a tour to start planning dates and locations.</p>
            <button className="tour-button-secondary" type="button" onClick={() => { setEditing(NEW_TOUR_EDITOR_STATE); }}>Create your first tour</button>
          </div>
        )}
        {tours.length > 0 && (
          <table className="tour-table">
            <thead><tr><th scope="col">Tour</th><th scope="col">Dates</th><th scope="col">Proposed events</th><th scope="col">Last updated</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead>
            <tbody>{tours.map((tour) => (
              <tr key={tour.id}>
                <td data-label="Tour"><span className="table-tour-name">{tour.input.name}</span></td>
                <td data-label="Dates">{format(parseISO(tour.input.startDate), DISPLAY_DATE_FORMAT)} – {format(parseISO(tour.input.endDate), DISPLAY_DATE_FORMAT)}</td>
                <td data-label="Proposed events">{tour.dates.length === 0 ? "Dates not planned" : `${tour.dates.length} proposed ${tour.dates.length === 1 ? "event" : "events"}`}</td>
                <td data-label="Last updated">{format(parseISO(tour.updatedAt), DISPLAY_DATE_FORMAT)}</td>
                <td className="table-action">
                  <button className="tour-icon-button" type="button" aria-label={`Plan ${tour.input.name}`} title={`Plan ${tour.input.name}`} disabled={deleting} onClick={() => { setPlanning(tour); }}><Route size={ICON_SIZE.action} aria-hidden="true" /></button>
                  {" "}
                  <button className="tour-icon-button" type="button" aria-label={`Edit ${tour.input.name}`} title={`Edit ${tour.input.name}`} disabled={deleting} onClick={() => { setEditing(tour); }}><Pencil size={ICON_SIZE.action} aria-hidden="true" /></button>
                  {" "}<button className="tour-icon-button tour-icon-button-danger" type="button" aria-label={`Delete ${tour.input.name}`} title={`Delete ${tour.input.name}`} disabled={deleting} onClick={() => { requestDeletion(tour); }}><Trash2 size={ICON_SIZE.action} aria-hidden="true" /></button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        )}
        {hasNextPage && (
          <div className="panel-footer"><button className="tour-button-secondary" type="button" disabled={isFetchingNextPage} onClick={() => { void fetchNextPage(); }}>
            {isFetchingNextPage ? "Loading..." : "Load more tours"}
          </button></div>
        )}
      </div>
    </section>
    )}
    </WorkspaceLayout>
  );
};
