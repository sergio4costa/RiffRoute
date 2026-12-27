import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DuckDBInstance, listValue } from "@duckdb/node-api";
import { z } from "zod";
import { VENUE_CATEGORIES, VENUE_RELEASE, venueCatalogSchema, venueManifestSchema, venueSchema } from "../src/features/tours/business/venues.ts";
import type { Venue } from "../src/features/tours/business/venues.ts";
import {
  OVERTURE_INDEX_URL, OVERTURE_MANIFEST_FILE, OVERTURE_PLACES_PREFIX, OVERTURE_STATES_FILE, OVERTURE_STORAGE_ORIGIN,
  OVERTURE_PUBLIC_PATH, PUBLIC_DIRECTORY, US_COUNTRY_CODE, US_REGION_COUNT, US_REGION_PATTERN, VENUE_CATALOG_PATH,
} from "../src/constants/index.ts";
import { DUCKDB_HTTP_SETUP, DUCKDB_MEMORY_LIMIT, DUCKDB_THREADS, OVERTURE_PLACE_COLLECTION, US_SPATIAL_WINDOWS } from "./constants.ts";

const OUTPUT = join(import.meta.dirname, "..", PUBLIC_DIRECTORY, VENUE_CATALOG_PATH);
const sourceSchema = z.array(z.object({
  href: z.url().startsWith(`${OVERTURE_STORAGE_ORIGIN}/release/${VENUE_RELEASE}/${OVERTURE_PLACES_PREFIX}`),
}));
const statesFile: unknown = JSON.parse(await readFile(join(import.meta.dirname, "..", PUBLIC_DIRECTORY, OVERTURE_PUBLIC_PATH, OVERTURE_STATES_FILE), "utf8"));
const { states } = z.object({
  release: z.literal(VENUE_RELEASE), states: z.array(z.object({ region: z.string().regex(US_REGION_PATTERN) })).length(US_REGION_COUNT),
}).parse(statesFile);
const regions = new Set(states.map((state) => state.region));
if (regions.size !== US_REGION_COUNT) throw new Error(`The state catalog must contain ${US_REGION_COUNT} distinct regions.`);
const byRegion = new Map<string, Map<string, Venue>>(states.map((state) => [state.region, new Map()]));
const database = await DuckDBInstance.create(":memory:", { memory_limit: DUCKDB_MEMORY_LIMIT, threads: DUCKDB_THREADS });
const connection = await database.connect();
try {
  await connection.run(DUCKDB_HTTP_SETUP);
  const index = await connection.runAndReadAll(`
    SELECT assets.aws.href AS href FROM read_parquet(?)
    WHERE collection = ? AND (
      (bbox.xmin <= ? AND bbox.xmax >= ? AND bbox.ymin <= ? AND bbox.ymax >= ?)
      OR (bbox.xmin <= ? AND bbox.xmax >= ? AND bbox.ymin <= ? AND bbox.ymax >= ?)
      OR (bbox.xmin <= ? AND bbox.xmax >= ? AND bbox.ymin <= ? AND bbox.ymax >= ?)
      OR (bbox.xmin <= ? AND bbox.xmax >= ? AND bbox.ymin <= ? AND bbox.ymax >= ?)
    ) ORDER BY href
  `, [OVERTURE_INDEX_URL, OVERTURE_PLACE_COLLECTION,
    ...Object.values(US_SPATIAL_WINDOWS).flatMap(({ east, west, north, south }) => [east, west, north, south])]);
  const sources = sourceSchema.parse(index.getRowObjectsJson());
  if (sources.length === 0) throw new Error("The Overture index contains no US-intersecting place files.");
  for (const [index, source] of sources.entries()) {
    process.stdout.write(`Reading source ${index + 1}/${sources.length}.\n`);
    const result = await connection.runAndReadAll(`
      SELECT p.id, p.names.primary AS name, p.basic_category AS basicCategory,
        p.taxonomy.primary AS category, p.taxonomy.hierarchy AS categories,
        p.bbox.xmin AS longitude, p.bbox.ymin AS latitude, p.confidence,
        p.operating_status AS operatingStatus, p.addresses, p.websites, p.socials,
        p.emails, p.phones, p.sources
      FROM read_parquet(?) p
      WHERE p.names.primary IS NOT NULL AND p.bbox.xmin IS NOT NULL AND p.bbox.ymin IS NOT NULL
        AND EXISTS (SELECT 1 FROM UNNEST(p.addresses) a(address) WHERE a.address.country = ?)
        AND (list_has_any(p.taxonomy.hierarchy, ?) OR list_contains(?, p.basic_category))
    `, [source.href, US_COUNTRY_CODE, listValue(VENUE_CATEGORIES), listValue(VENUE_CATEGORIES)]);
    const venues = z.array(venueSchema).parse(result.getRowObjectsJson());
    for (const venue of venues) {
      for (const [region, entries] of byRegion) {
        const addresses = venue.addresses.filter((address) => address.country === US_COUNTRY_CODE && address.region === region);
        if (addresses.length > 0) entries.set(venue.id, { ...venue, addresses });
      }
    }
    process.stdout.write(`Validated ${venues.length} venue candidates from source ${index + 1}.\n`);
  }
  await mkdir(OUTPUT, { recursive: true });
  const counts = [];
  for (const [region, entries] of byRegion) {
    const venues = [...entries.values()].sort((left, right) => left.id.localeCompare(right.id));
    const catalog = venueCatalogSchema.parse({ release: VENUE_RELEASE, region, venues });
    await writeFile(join(OUTPUT, `${region}.json.tmp`), JSON.stringify(catalog));
    counts.push({ region, count: venues.length });
  }
  const manifest = venueManifestSchema.parse({
    release: VENUE_RELEASE, generatedAt: new Date().toISOString(),
    sourceFiles: sources.map((source) => source.href), categories: [...VENUE_CATEGORIES], regions: counts,
  });
  for (const { region } of counts) await rename(join(OUTPUT, `${region}.json.tmp`), join(OUTPUT, `${region}.json`));
  await writeFile(join(OUTPUT, `${OVERTURE_MANIFEST_FILE}.tmp`), JSON.stringify(manifest));
  await rename(join(OUTPUT, `${OVERTURE_MANIFEST_FILE}.tmp`), join(OUTPUT, OVERTURE_MANIFEST_FILE));
  process.stdout.write(`Published ${counts.reduce((sum, entry) => sum + entry.count, 0)} candidates across ${US_REGION_COUNT} regions.\n`);
} finally {
  connection.closeSync();
  database.closeSync();
}
