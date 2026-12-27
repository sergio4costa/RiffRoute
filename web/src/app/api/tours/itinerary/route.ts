import { calculateItineraryData } from "@/server/tours/itineraryApi";
import { withAuth } from "@/server/auth";

export const dynamic = "force-dynamic";
export const POST = withAuth(calculateItineraryData);
