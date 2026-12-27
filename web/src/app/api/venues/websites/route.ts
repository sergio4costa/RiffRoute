import { checkVenueWebsites } from "@/server/venues";
import { withAuth } from "@/server/auth";

export const dynamic = "force-dynamic";
export const GET = withAuth(checkVenueWebsites);
