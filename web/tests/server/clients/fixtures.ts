export const transportSettings = {
  timeout: 100,
  retry: { attempts: 1, delay: 2, factor: 2, maxDelay: 4, budget: 500, jitter: true },
  circuitBreaker: { failures: 2, cooldown: 50 },
};

export const routeRequest = {
  origin: [-122.3, 47.6], destination: [-122.4, 47.7], travelMode: "Car",
};

export const routeResponse = {
  Routes: [{
    Summary: { Distance: 1_000, Duration: 300 },
    Legs: [{ Geometry: { LineString: [[-122.3, 47.6], [-122.4, 47.7]] } }],
  }],
};
