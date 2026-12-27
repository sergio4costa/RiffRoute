import { ZodError } from "zod";

export const formatTourError = (issue: unknown): string => {
  if (issue instanceof ZodError) return issue.issues[0]?.message ?? "Invalid tour details.";
  if (issue instanceof Error) return issue.message;
  return "Unable to validate the tour.";
};
