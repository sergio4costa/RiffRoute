"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { TourRecord } from "../business";
import { deleteTour, listTours } from "../services";
import { type NEW_TOUR_EDITOR_STATE, QUERY_AUTOMATIC_RETRIES, TOURS_QUERY_KEY } from "@/constants";

export const useTours = () => {
  const [editing, setEditing] = useState<TourRecord | typeof NEW_TOUR_EDITOR_STATE | undefined>();
  const [saving, setSaving] = useState(false);
  const client = useQueryClient();
  const deletion = useMutation({
    mutationFn: (tour: TourRecord) => deleteTour(tour.id, tour.version),
    onSuccess: async () => { await client.invalidateQueries({ queryKey: TOURS_QUERY_KEY }); },
  });
  const query = useInfiniteQuery({
    queryKey: TOURS_QUERY_KEY,
    queryFn: ({ pageParam }) => listTours(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
    retry: QUERY_AUTOMATIC_RETRIES,
  });
  return {
    ...query, editing, setEditing, saving, setSaving,
    deletionError: deletion.error, deleting: deletion.isPending,
    requestDeletion: (tour: TourRecord) => {
      if (window.confirm(`Permanently delete "${tour.input.name}"? This affects everyone using the shared workspace.`)) {
        deletion.mutate(tour);
      }
    },
  };
};
