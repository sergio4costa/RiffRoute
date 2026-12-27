export const DAY_MS = 86_400_000;
export const UTC_DATE_MIDNIGHT = "T00:00:00Z";
export const FORM_DATE_FORMAT = "yyyy-MM-dd";
export const DISPLAY_DATE_FORMAT = "MMM d, yyyy";
export const ICON_SIZE = { navigation: 17, action: 18, calendar: 19, panel: 20, remove: 14 } as const;
export const EXPLORER_PANEL = { cities: "cities", map: "map", venues: "venues" } as const;
export const EXPLORER_PANELS = [
  { value: EXPLORER_PANEL.cities, label: "Cities" },
  { value: EXPLORER_PANEL.map, label: "Map" },
  { value: EXPLORER_PANEL.venues, label: "Venues" },
] as const;
