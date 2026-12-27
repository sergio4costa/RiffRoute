export const maps: Map[] = [];
export const markers: Marker[] = [];
export const bounds: LngLatBounds[] = [];
let failMap = false;

export const setMapFailure = (value: boolean) => { failMap = value; };
export const setWorkerUrl = jest.fn();

export class Map {
  addControl = jest.fn();
  errorHandler: (() => void) | undefined;
  loadHandler: (() => void) | undefined;
  on = jest.fn((event: string, handler: () => void) => {
    if (event === "error") this.errorHandler = handler;
    if (event === "load") this.loadHandler = handler;
  });
  addSource = jest.fn();
  addLayer = jest.fn();
  removeSource = jest.fn();
  removeLayer = jest.fn();
  remove = jest.fn();
  flyTo = jest.fn();
  fitBounds = jest.fn();
  resize = jest.fn();

  constructor() {
    if (failMap) throw new Error("WebGL unavailable");
    maps.push(this);
  }
}

export class Marker {
  setLngLat = jest.fn(() => this);
  addTo = jest.fn(() => this);
  remove = jest.fn();

  readonly element: HTMLElement | undefined;
  constructor(options: { element?: HTMLElement }) {
    this.element = options.element;
    markers.push(this);
  }
}

export class NavigationControl {}

export class LngLatBounds {
  extend = jest.fn();
  constructor() { bounds.push(this); }
}
