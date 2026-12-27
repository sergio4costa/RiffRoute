import { deleteTour, listTours, saveTour } from "@/server/tours";
import { withAuth } from "@/server/auth";

export const dynamic = "force-dynamic";
export const GET = withAuth(listTours);
export const POST = withAuth(saveTour);
export const DELETE = withAuth(deleteTour);
