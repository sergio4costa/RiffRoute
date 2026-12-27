export const register = async (): Promise<void> => {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { validateRuntimeConfiguration } = await import("./server/configuration");
    validateRuntimeConfiguration();
  }
};
