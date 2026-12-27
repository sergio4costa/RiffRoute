import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DuckDBInstance } from "@duckdb/node-api";
import { z } from "zod";
import { divisionSchema } from "../src/features/tours/business/geography.ts";
import {
  OVERTURE_CITIES_INDEX_FILE, OVERTURE_DIVISIONS_SOURCE, OVERTURE_RELEASE, OVERTURE_STATES_FILE,
  OVERTURE_DIVISION_TYPE, OVERTURE_PUBLIC_PATH, PUBLIC_DIRECTORY, US_COUNTRY_CODE, US_REGION_COUNT,
} from "../src/constants/index.ts";
import { DUCKDB_HTTP_SETUP } from "./constants.ts";
const OUTPUT = join(import.meta.dirname, "..", PUBLIC_DIRECTORY, OVERTURE_PUBLIC_PATH);

const database = await DuckDBInstance.create();
const connection = await database.connect();
try {
  await connection.run(DUCKDB_HTTP_SETUP);
  const result = await connection.runAndReadAll(`
    SELECT id, names.primary AS name, subtype, region,
      bbox.xmin AS longitude, bbox.ymin AS latitude, population
    FROM read_parquet(?)
    WHERE country = ? AND subtype IN (?, ?)
      AND region IS NOT NULL AND names.primary IS NOT NULL
      AND bbox.xmin IS NOT NULL AND bbox.ymin IS NOT NULL
    ORDER BY population DESC NULLS LAST, names.primary, id
  `, [OVERTURE_DIVISIONS_SOURCE, US_COUNTRY_CODE, OVERTURE_DIVISION_TYPE.region, OVERTURE_DIVISION_TYPE.locality]);
  const divisions = z.array(divisionSchema).parse(result.getRowObjectsJson());
  const states = divisions.filter((division) => division.subtype === OVERTURE_DIVISION_TYPE.region);
  if (states.length !== US_REGION_COUNT || new Set(states.map((state) => state.region)).size !== US_REGION_COUNT) {
    throw new Error(`Overture must provide exactly ${US_REGION_COUNT} US regions, including the District of Columbia.`);
  }
  await mkdir(OUTPUT, { recursive: true });
  await writeFile(join(OUTPUT, OVERTURE_STATES_FILE), JSON.stringify({ release: OVERTURE_RELEASE, states }));
  const stateRegions = new Set(states.map((state) => state.region));
  const nationalCities = divisions.filter((division) => division.subtype === OVERTURE_DIVISION_TYPE.locality && stateRegions.has(division.region))
    .map(({ id, name, region }) => [id, name, region]);
  await writeFile(join(OUTPUT, OVERTURE_CITIES_INDEX_FILE), JSON.stringify({ release: OVERTURE_RELEASE, cities: nationalCities }));
  for (const state of states) {
    const cities = divisions.filter((division) => division.subtype === OVERTURE_DIVISION_TYPE.locality && division.region === state.region);
    if (cities.length === 0) throw new Error(`No localities found for ${state.region}.`);
    await writeFile(join(OUTPUT, `${state.region}.json`), JSON.stringify({ release: OVERTURE_RELEASE, cities }));
  }
  process.stdout.write(`Extracted ${states.length} regions and ${divisions.length - states.length} localities.\n`);
} finally {
  connection.closeSync();
  database.closeSync();
}
