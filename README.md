# RiffRoute

I built RiffRoute as a demo to explore using Overture Maps data in a practical
application. The idea is to use city and venue data to plan a music tour:
select candidate venues, create an itinerary, and check travel between stops.
For this demo, the geographic scope is limited to the United States. The
application does not book venues or search for real flights.

**Open the live demo in [https://valid.sergioacosta.me](https://valid.sergioacosta.me)**

The password to join de demo is: live.project

## Try it

1. Sign in and select **Create tour**.
2. Choose a date range, optional area and cities, and tour settings.
3. Explore Overture venues, inspect their details, and select candidates.
4. Save the tour. With a candidate in each selected city, open the tour plan to
   generate an itinerary, adjust its calendar and travel, then save it.
5. Return to the dashboard to edit, plan, or delete a tour.

Selected venues are **candidates**, not reservations. Booking status is entered
manually.

## Architecture

```text
Browser ── HTTPS ──> AWS WAF ──> CloudFront
                                  ├── static assets and Overture catalogs ──> private S3
                                  └── pages and API ──> Next.js on Lambda
                                                           ├── DynamoDB: shared tours
                                                           ├── Secrets Manager: access
                                                           └── Amazon Location: routes and time zones

MapLibre in the browser ──> OpenFreeMap tiles
```

AWS CDK defines the infrastructure. CloudFront caches static assets and
catalogs; dynamic requests reach Lambda. Tour writes use version checks, and
the server revalidates itineraries and route information before saving.
The custom domain uses an ACM certificate in `us-east-1`; its DNS validation
record must remain in place for automatic renewal.

For a first deployment, run `npx cdk deploy RiffRouteCertificate-dev --exclusively`
from `cdk/`, add ACM's validation CNAME to DNS, and wait for the certificate to
be issued. Then run `npm run deploy` from the project root and point the domain
CNAME to the CloudFront distribution.

## Decisions and trade-offs

- **Compute:** One Next.js Lambda keeps deployment simple, but couples the UI
  and API and has execution limits and possible cold starts. For larger
  production requirements, I would consider ECS and Fargate for independently
  scalable services, accepting added operational complexity and cost.
- **User accounts:** The demo uses one shared password instead of accounts, so
  everyone can access and modify the same tours. A production system would
  provide individual accounts and keep each user's data independent.
- **Storage:** On-demand DynamoDB and version checks simplify persistence and
  prevent conflicting edits, but the shared data model would need to evolve for
  isolated accounts and higher traffic.
- **Data and maps:** Pre-extracted Overture catalogs and OpenFreeMap simplify
  discovery, but data can be incomplete or outdated and maps depend on an
  external service. Venue details and bookings require independent verification.
- **Planning:** A proximity heuristic and estimated flights produce a useful
  draft, not an optimal itinerary or real flight schedule. Rechecking road
  routes and time zones improves consistency but adds latency and provider cost.
- **Operations:** Rate limits, a shared Location quota, monitoring, and budget
  alerts help protect the demo, but do not cap total spending or replace
  production-level monitoring, load testing, and recovery planning.

## Run locally

Requires Node.js 26 (see [.nvmrc](.nvmrc)), npm, and access to configured AWS
resources for the app's authentication, tours, and itinerary features.

The server validates its environment on startup. Configure `AWS_REGION`,
`TOURS_TABLE_NAME`, `AUTH_PASSWORD_SECRET_ARN`, `AUTH_SESSION_SECRET_ARN`,
`DAILY_LOCATION_CALL_LIMIT`, and `LOG_LEVEL` in `web/.env.local`; use an
authorized AWS profile without putting credentials or secret values in the
repository. Secret ARNs are available in the deployed Lambda configuration and
the table name in the DynamoDB stack outputs. Local development using the demo
resources shares its tours and Location quota.

```sh
nvm use
npm ci
npm run dev
```

```sh
npm run test:coverage
npm run lint
npm run typecheck
npm run build
```

## Author

[@sergio4costa](https://github.com/sergio4costa).

Geographic data: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
and [Overture Maps Foundation and source licenses](https://docs.overturemaps.org/attribution/).

Note: GitHub Copilot, with the Fusion model selection, was used as development assistance.
      Also defined the agent riffroute.agent.md.
