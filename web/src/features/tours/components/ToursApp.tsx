"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { ToursDashboard } from "./ToursDashboard";

export const ToursApp = () => {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}><ToursDashboard /></QueryClientProvider>;
};
