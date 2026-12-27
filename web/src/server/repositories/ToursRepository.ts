import "server-only";
import { ConditionalCheckFailedException, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand, DynamoDBDocumentClient, PutCommand, QueryCommand, UpdateCommand,
  type DeleteCommandInput, type DeleteCommandOutput, type PutCommandInput, type PutCommandOutput,
  type QueryCommandInput, type QueryCommandOutput,
  type UpdateCommandInput, type UpdateCommandOutput,
} from "@aws-sdk/lib-dynamodb";
import { z } from "zod";
import { tourRecordSchema, type TourDraft, type TourRecord } from "@/features/tours/business";
import { getRepositoryConfiguration } from "../configuration";
import {
  ISO_DATE_LENGTH, LOCATION_QUOTA_CONDITION, LOCATION_QUOTA_COUNT_ATTRIBUTE, LOCATION_QUOTA_EXPIRY_SECONDS,
  LOCATION_QUOTA_SCOPE, LOCATION_QUOTA_TTL_ATTRIBUTE, LOCATION_QUOTA_UPDATE, MILLISECONDS_PER_SECOND,
  NEW_TOUR_VERSION, SHARED_TOUR_SCOPE, TOURS_PAGE_SIZE, TOUR_CREATE_CONDITION, TOUR_EXPRESSION_ALIAS,
  TOUR_EXPRESSION_VALUE, TOUR_KEY_CONDITION, TOUR_TABLE_KEY, TOUR_TABLE_VERSION_ATTRIBUTE, TOUR_UPDATE_CONDITION,
} from "@/constants";

const storedTourSchema = tourRecordSchema.extend({ [TOUR_TABLE_KEY.scope]: z.literal(SHARED_TOUR_SCOPE), [TOUR_TABLE_KEY.id]: z.uuid() });
const scopeAttribute = { [TOUR_EXPRESSION_ALIAS.scope]: TOUR_TABLE_KEY.scope };
const versionedAttributes = { ...scopeAttribute, [TOUR_EXPRESSION_ALIAS.version]: TOUR_TABLE_VERSION_ATTRIBUTE };

export class TourConflictError extends Error {
  constructor() {
    super("This tour has changed or already exists. Refresh and try again.");
  }
}

export class LocationQuotaExceededError extends Error {
  constructor() {
    super("The daily route and time-zone calculation limit has been reached. Please try again after midnight UTC.");
  }
}

export interface ToursDatabase {
  readonly query: (input: QueryCommandInput) => Promise<QueryCommandOutput>;
  readonly put: (input: PutCommandInput) => Promise<PutCommandOutput>;
  readonly delete: (input: DeleteCommandInput) => Promise<DeleteCommandOutput>;
  readonly update: (input: UpdateCommandInput, signal?: AbortSignal) => Promise<UpdateCommandOutput>;
}

export class ToursRepository {
  private readonly client: ToursDatabase;
  private readonly tableName: string;

  constructor(client: ToursDatabase, tableName: string) {
    this.client = client;
    this.tableName = tableName;
  }

  async list(cursor?: string): Promise<{ tours: TourRecord[]; nextCursor?: string }> {
    const result = await this.client.query({
      TableName: this.tableName,
      KeyConditionExpression: TOUR_KEY_CONDITION,
      ExpressionAttributeNames: scopeAttribute,
      ExpressionAttributeValues: { [TOUR_EXPRESSION_VALUE.scope]: SHARED_TOUR_SCOPE },
      Limit: TOURS_PAGE_SIZE,
      ConsistentRead: true,
      ...(cursor === undefined ? {} : { ExclusiveStartKey: { [TOUR_TABLE_KEY.scope]: SHARED_TOUR_SCOPE, [TOUR_TABLE_KEY.id]: cursor } }),
    });
    const tours = (result.Items ?? []).map(toRecord);
    const nextCursor = result.LastEvaluatedKey === undefined
      ? undefined : z.uuid().parse(result.LastEvaluatedKey[TOUR_TABLE_KEY.id]);
    return { tours, ...(nextCursor === undefined ? {} : { nextCursor }) };
  }

  async save(id: string, version: number, draft: TourDraft): Promise<TourRecord> {
    const record = tourRecordSchema.parse({
      id, version: version + 1, updatedAt: new Date().toISOString(), ...draft,
    });
    try {
      await this.client.put({
        TableName: this.tableName,
        Item: { ...record, [TOUR_TABLE_KEY.scope]: SHARED_TOUR_SCOPE, [TOUR_TABLE_KEY.id]: id },
        ConditionExpression: version === NEW_TOUR_VERSION
          ? TOUR_CREATE_CONDITION
          : TOUR_UPDATE_CONDITION,
        ExpressionAttributeNames: version === NEW_TOUR_VERSION
          ? scopeAttribute : versionedAttributes,
        ...(version === NEW_TOUR_VERSION ? {} : { ExpressionAttributeValues: { [TOUR_EXPRESSION_VALUE.version]: version } }),
      });
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) throw new TourConflictError();
      throw error;
    }
    return record;
  }

  async delete(id: string, version: number): Promise<void> {
    try {
      await this.client.delete({
        TableName: this.tableName,
        Key: { [TOUR_TABLE_KEY.scope]: SHARED_TOUR_SCOPE, [TOUR_TABLE_KEY.id]: id },
        ConditionExpression: TOUR_UPDATE_CONDITION,
        ExpressionAttributeNames: versionedAttributes,
        ExpressionAttributeValues: { [TOUR_EXPRESSION_VALUE.version]: version },
      });
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) throw new TourConflictError();
      throw error;
    }
  }

  async reserveLocationCall(limit: number, signal?: AbortSignal): Promise<void> {
    signal?.throwIfAborted();
    const now = new Date();
    try {
      await this.client.update({
        TableName: this.tableName,
        Key: { [TOUR_TABLE_KEY.scope]: LOCATION_QUOTA_SCOPE, [TOUR_TABLE_KEY.id]: now.toISOString().slice(0, ISO_DATE_LENGTH) },
        UpdateExpression: LOCATION_QUOTA_UPDATE,
        ConditionExpression: LOCATION_QUOTA_CONDITION,
        ExpressionAttributeNames: { "#expires": LOCATION_QUOTA_TTL_ATTRIBUTE, "#count": LOCATION_QUOTA_COUNT_ATTRIBUTE },
        ExpressionAttributeValues: { ":expires": Math.floor(now.getTime() / MILLISECONDS_PER_SECOND) + LOCATION_QUOTA_EXPIRY_SECONDS,
          ":one": 1, ":limit": limit },
      }, signal);
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) throw new LocationQuotaExceededError();
      throw error;
    }
  }
}

const toRecord = (value: unknown): TourRecord => {
  const parsed = storedTourSchema.safeParse(value);
  if (!parsed.success || parsed.data.id !== parsed.data[TOUR_TABLE_KEY.id]) throw new Error("Invalid stored tour.");
  const { id, version, updatedAt, input, dates, candidates, itinerary } = parsed.data;
  return {
    id, version, updatedAt, input, dates, ...(candidates === undefined ? {} : { candidates }),
    ...(itinerary === undefined ? {} : { itinerary }),
  };
};

let repository: ToursRepository | undefined;

export const getToursRepository = (): Pick<ToursRepository, "list" | "save" | "delete" | "reserveLocationCall"> => {
  if (repository === undefined) {
    const config = getRepositoryConfiguration();
    const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: config.region }), {
      marshallOptions: { removeUndefinedValues: true },
    });
    repository = new ToursRepository({
      query: (input) => client.send(new QueryCommand(input)),
      put: (input) => client.send(new PutCommand(input)),
      delete: (input) => client.send(new DeleteCommand(input)),
      update: (input, signal) => client.send(new UpdateCommand(input), { abortSignal: signal }),
    }, config.tableName);
  }
  return repository;
};
