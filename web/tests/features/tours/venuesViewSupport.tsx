import type { Division, TourInput } from "@/features/tours/business";
import { VenueResults } from "@/features/tours/components/VenueResults";
import { useVenues } from "@/features/tours/hooks";
import { getCities, getVenueManifest, getVenues, getVenueWebsites } from "@/features/tours/services";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { houstonFixture as city, venueManifestFixture as manifest, texasFixture as texas, venueFixture as venue } from "./venueFixtures";

jest.mock("@/features/tours/services", () => ({ getCities: jest.fn(), getVenueManifest: jest.fn(), getVenues: jest.fn(), getVenueWebsites: jest.fn() }));

export const area: TourInput["area"] = { type: "cities", cities: [city.label], locations: [city] };
export const Discovery = ({ input, state }: { readonly input: TourInput["area"]; readonly state?: Division }) => {
  const discovery = useVenues(input, state);
  return <>
    <VenueResults discovery={discovery} minimumCapacity="50" maximumCapacity="200" candidates={[]} onToggleCandidate={jest.fn()} />
    <nav aria-label="Test city navigation">{discovery.cities.map((city) => (
      <button type="button" key={city.id} onClick={() => { discovery.chooseCity(city.id); }}>Explore {city.label}</button>
    ))}</nav>
    <output aria-label="Focused venue">{discovery.focusedLocation?.label}</output>
  </>;
};
export const Wrapper = ({ input = area, state }: { readonly input?: TourInput["area"]; readonly state?: Division }) => {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}><Discovery input={input} state={state} /></QueryClientProvider>;
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getVenueManifest).mockResolvedValue(manifest);
  jest.mocked(getVenues).mockResolvedValue([venue]);
  jest.mocked(getVenueWebsites).mockResolvedValue({ websites: venue.websites ?? [], unavailable: 0, timedOut: 0 });
  jest.mocked(getCities).mockResolvedValue([{ ...texas, id: city.id, name: "Houston", subtype: "locality", population: 2300000 }]);
});
