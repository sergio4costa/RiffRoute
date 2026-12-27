import { z } from "zod";
import { tourRecordSchema, type TourDraft, type TourRecord } from "../business";
import { HTTP_METHOD, TOURS_API_PATH, TOURS_CURSOR_PARAMETER } from "@/constants";
import { readResponse, sendJson } from "./http";

const pageSchema = z.strictObject({
  tours: z.array(tourRecordSchema),
  nextCursor: z.uuid().optional(),
});

export const listTours = async (cursor?: string) => {
  const query = cursor === undefined ? "" : `?${TOURS_CURSOR_PARAMETER}=${encodeURIComponent(cursor)}`;
  const response = await fetch(`${TOURS_API_PATH}${query}`);
  return pageSchema.parse(await readResponse(response));
};

export const saveTour = async (id: string, version: number, draft: TourDraft): Promise<TourRecord> => {
  const response = await sendJson(TOURS_API_PATH, HTTP_METHOD.post, { id, version, ...draft });
  return tourRecordSchema.parse(await readResponse(response));
};

export const deleteTour = async (id: string, version: number): Promise<void> => {
  const query = new URLSearchParams({ id, version: String(version) });
  const response = await fetch(`${TOURS_API_PATH}?${query}`, { method: HTTP_METHOD.delete });
  z.strictObject({ deleted: z.literal(true) }).parse(await readResponse(response));
};

