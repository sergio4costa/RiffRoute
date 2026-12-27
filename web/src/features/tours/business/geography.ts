import { z } from "zod";
import {
  MAX_LATITUDE, MAX_LONGITUDE, MIN_LATITUDE, MIN_LONGITUDE, OVERTURE_DIVISION_TYPE, SUGGESTED_CITY_LIMIT, US_REGION_PATTERN, US_REGION_PREFIX,
} from "#constants";

export const divisionSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  subtype: z.enum(Object.values(OVERTURE_DIVISION_TYPE)),
  region: z.string().regex(US_REGION_PATTERN),
  longitude: z.number().min(MIN_LONGITUDE).max(MAX_LONGITUDE),
  latitude: z.number().min(MIN_LATITUDE).max(MAX_LATITUDE),
  population: z.number().int().nonnegative().nullable(),
});

export type Division = z.infer<typeof divisionSchema>;
export const populousCities = (cities: readonly Division[]): Division[] =>
  cities.filter((city): city is Division & { population: number } => city.population !== null && city.population > 0)
    .sort((left, right) => right.population - left.population || left.name.localeCompare(right.name))
    .slice(0, SUGGESTED_CITY_LIMIT);
export type CitySuggestion = Pick<Division, "id" | "name" | "region">;
export type SelectedLocation = {
  id: string;
  label: string;
  region: string;
  longitude: number;
  latitude: number;
};

export const toSelectedLocation = (place: Division): SelectedLocation => ({
  id: place.id,
  label: `${place.name}, ${place.region.slice(US_REGION_PREFIX.length)}`,
  region: place.region,
  longitude: place.longitude,
  latitude: place.latitude,
});
