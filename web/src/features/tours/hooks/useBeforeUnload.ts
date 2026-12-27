"use client";

import { useEffect } from "react";

export const useBeforeUnload = (hasChanges: () => boolean): void => {
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (hasChanges()) event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => { window.removeEventListener("beforeunload", beforeUnload); };
  }, [hasChanges]);
};
