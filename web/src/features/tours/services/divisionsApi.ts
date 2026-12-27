import { z } from "zod";
import { divisionSchema, type CitySuggestion } from "../business";
import {
  OVERTURE_CITIES_INDEX_FILE, OVERTURE_PUBLIC_PATH, OVERTURE_RELEASE_PATTERN, OVERTURE_STATES_FILE, US_REGION_PATTERN,
} from "@/constants";

const releaseSchema = z.string().regex(OVERTURE_RELEASE_PATTERN);
const regionSchema = z.string().regex(US_REGION_PATTERN);
const cityIndexSchema = z.object({
  release: releaseSchema,
  cities: z.array(z.tuple([z.string().min(1), z.string().min(1), regionSchema])),
});

export const getNationalCities = async (): Promise<CitySuggestion[]> => {
  const response = await fetch(`${OVERTURE_PUBLIC_PATH}/${OVERTURE_CITIES_INDEX_FILE}`);
  if (!response.ok) throw new Error("Unable to load the national city catalog.");
  const body: unknown = await response.json();
  return cityIndexSchema.parse(body).cities.map(([id, name, region]) => ({ id, name, region }));
};

export const getStates = async () => {
  const response = await fetch(`${OVERTURE_PUBLIC_PATH}/${OVERTURE_STATES_FILE}`);
  if (!response.ok) throw new Error("Unable to load states.");
  const body: unknown = await response.json();
  return z.object({ release: releaseSchema, states: z.array(divisionSchema) }).parse(body).states
    .sort((left, right) => left.name.localeCompare(right.name));
};

export const getCities = async (region: string) => {
  const validRegion = regionSchema.parse(region);
  const response = await fetch(`${OVERTURE_PUBLIC_PATH}/${validRegion}.json`);
  if (!response.ok) throw new Error("Unable to load cities for this state.");
  const body: unknown = await response.json();
  return z.object({ release: releaseSchema, cities: z.array(divisionSchema) }).parse(body).cities;
};
