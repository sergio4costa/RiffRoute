"use client";

import { MapPin, X } from "lucide-react";
import type { useGeography } from "../hooks";
import { ICON_SIZE, MIN_CITY_SEARCH_LENGTH, US_COUNTRY_NAME, US_REGION_PREFIX } from "@/constants";

interface AreaSelectorProps {
  readonly geography: ReturnType<typeof useGeography>;
}

export const AreaSelector = ({ geography }: AreaSelectorProps) => (
  <section className="space-y-4" aria-labelledby="area-title">
    <div>
      <p id="area-title" className="field-title">Where are you going? <span>Optional</span></p>
      <p className="field-hint">Start with the whole country, narrow it to a state, or add cities.</p>
    </div>
    <div className="country-choice"><MapPin size={ICON_SIZE.action} aria-hidden="true" />{US_COUNTRY_NAME} <span>Country</span></div>
    <label className="tour-label">State
      <select className="tour-input" value={geography.stateChoice} disabled={geography.citySelectionPending}
        onChange={(event) => { geography.chooseState(event.target.value); }}>
        <option value="">All United States</option>
        {geography.stateChoice !== "" && geography.selectedState === undefined && (
          <option value={geography.stateChoice}>{geography.stateChoice}</option>
        )}
        {geography.states.map((state) => <option key={state.id} value={state.region}>{state.name}</option>)}
      </select>
    </label>
    {geography.statesPending && <p className="field-hint">Loading states...</p>}
    {geography.statesError !== null && <p role="alert" className="field-error">Could not load states. Try refreshing the page.</p>}
    {(geography.stateChoice === "" || geography.selectedState !== undefined) && (
      <div className="city-search">
        <label className="tour-label">Add cities
          <input className="tour-input" value={geography.search} placeholder="Search cities" autoComplete="off" disabled={geography.citySelectionPending}
            onChange={(event) => { geography.setSearch(event.target.value); }} />
        </label>
        {geography.citiesPending && <p className="field-hint">Loading cities...</p>}
        {geography.citySelectionPending && <p className="field-hint">Adding city...</p>}
        {geography.citiesError !== null && <p role="alert" className="field-error">Could not load cities. Try refreshing the page.</p>}
        {geography.selectedState !== undefined && geography.suggestedCities.length > 0 && (
          <>
            <p className="field-hint">Suggested cities in {geography.selectedState.name}, by recorded population</p>
            <ul className="city-results" aria-label="Suggested cities">
              {geography.suggestedCities.map((city) => (
                <li key={city.id}><button type="button" disabled={geography.citySelectionPending} onClick={() => { geography.selectCity(city); }}>
                  {city.name} <span>{city.region.slice(US_REGION_PREFIX.length)}</span>
                </button></li>
              ))}
            </ul>
          </>
        )}
        {geography.matches.length > 0 && (
          <ul className="city-results" aria-label="City suggestions">
            {geography.matches.map((city) => (
              <li key={city.id}><button type="button" disabled={geography.citySelectionPending} onClick={() => { geography.selectCity(city); }}>
                {city.name} <span>{city.region.slice(US_REGION_PREFIX.length)}</span>
              </button></li>
            ))}
          </ul>
        )}
        {!geography.citiesPending && geography.citiesError === null && geography.search.trim().length >= MIN_CITY_SEARCH_LENGTH && geography.matches.length === 0 && (
          <p className="field-hint">No matching cities found in Overture.</p>
        )}
      </div>
    )}
    {geography.cityNames.length > 0 && (
      <ul className="city-chips" aria-label="Selected cities">
        {geography.cityNames.map((name, index) => (
          <li key={`${name}-${index}`}><span>{name}</span>
            <button type="button" aria-label={`Remove ${name}`} disabled={geography.citySelectionPending} onClick={() => { geography.removeCity(index); }}><X size={ICON_SIZE.remove} /></button>
          </li>
        ))}
      </ul>
    )}
    {geography.selectionError !== "" && <p role="alert" className="field-error">{geography.selectionError}</p>}
  </section>
);
