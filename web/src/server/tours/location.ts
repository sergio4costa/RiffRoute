import "server-only";
import { createItineraryLocationClient } from "../clients";
import { getQuotaConfiguration } from "../configuration";
import { getToursRepository } from "../repositories";

export const itineraryLocation = createItineraryLocationClient(async (signal) => {
  const { dailyLimit } = getQuotaConfiguration();
  await getToursRepository().reserveLocationCall(dailyLimit, signal);
});
