/** @jest-environment node */
import { DeleteCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type * as DynamoTypes from "@aws-sdk/lib-dynamodb";
import { getToursRepository } from "@/server/repositories";

jest.mock("server-only", () => ({}));
jest.mock("@aws-sdk/lib-dynamodb", () => {
  const actual = jest.requireActual<typeof DynamoTypes>("@aws-sdk/lib-dynamodb");
  return {
    ...actual,
    DynamoDBDocumentClient: {
      from: () => ({ send: (command: unknown) => mockSend(command) }),
    },
  };
});

const mockSend = jest.fn<Promise<{ $metadata: object; Items?: never[] }>, [unknown]>();

it("reuses the document client for real query and put command construction", async () => {
  process.env.TOURS_TABLE_NAME = "tours";
  process.env.AWS_REGION = "us-west-2";
  mockSend.mockResolvedValue({ $metadata: {}, Items: [] });
  const repository = getToursRepository();
  await repository.list();
  await repository.save("7032321a-853f-484d-b48c-766c85cb403f", 0, {
    input: { name: "Tour", startDate: "2027-01-01", endDate: "2027-01-01",
      desiredEvents: 1, consecutiveEvents: 1, restDays: 1, venueCapacityRange: { min: 50, max: 200 } },
    dates: ["2027-01-01"],
  });
  expect(mockSend.mock.calls[0][0]).toBeInstanceOf(QueryCommand);
  expect(mockSend.mock.calls[1][0]).toBeInstanceOf(PutCommand);
  await repository.delete("7032321a-853f-484d-b48c-766c85cb403f", 1);
  expect(mockSend.mock.calls[2][0]).toBeInstanceOf(DeleteCommand);
  await repository.reserveLocationCall(500);
  expect(mockSend.mock.calls[3][0]).toBeInstanceOf(UpdateCommand);
  delete process.env.TOURS_TABLE_NAME;
  delete process.env.AWS_REGION;
});
