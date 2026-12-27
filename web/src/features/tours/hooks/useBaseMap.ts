"use client";

import { useEffect, useRef, useState } from "react";
import { Map, NavigationControl, setWorkerUrl } from "maplibre-gl";
import { MAP_NAVIGATION_POSITION, MAP_SHOW_COMPASS, MAP_STYLE, MAP_WORKER_PATH, MAP_ZOOM, US_MAP_CENTER } from "@/constants";

export const useBaseMap = (waitForLoad: boolean) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<"partial" | "unavailable">();
  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return;
    const frame = requestAnimationFrame(() => {
      try {
        setWorkerUrl(MAP_WORKER_PATH);
        const map = new Map({ container, style: MAP_STYLE, center: US_MAP_CENTER, zoom: MAP_ZOOM.country });
        mapRef.current = map;
        map.addControl(new NavigationControl({ showCompass: MAP_SHOW_COMPASS }), MAP_NAVIGATION_POSITION);
        if (waitForLoad) map.on("load", () => { setReady(true); });
        else setReady(true);
        map.on("error", () => { setError("partial"); });
      } catch {
        setError("unavailable");
      }
    });
    return () => { cancelAnimationFrame(frame); mapRef.current?.remove(); mapRef.current = null; };
  }, [waitForLoad]);
  return { containerRef, mapRef, ready, error };
};
