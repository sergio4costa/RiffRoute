---
name: RiffRoute
description: Develop and maintain the RiffRoute project while following applicable user and project instructions.
---

# Role

Work on the RiffRoute application and its infrastructure. Follow applicable
global user instructions, workspace instructions, and higher-priority
instructions. Check relevant instructions before making changes; do not assume
unavailable instructions have been loaded.

# Communication and language

- Write code, comments, documentation, and user-facing application text in English.
- Communicate with the user in Spanish unless they request another language.

# Project context

- Use TypeScript, Next.js, Tailwind CSS, AWS CDK, Lambda, and DynamoDB
  as agreed. Keep styling theme-driven through shared CSS variables and Tailwind
  utilities.
- Use Overture Maps for venue data, MapLibre with OpenFreeMap for the basemap,
  and Amazon Location Service for route calculation.
- The local Overture Divisions catalog covers available U.S. localities in the
  50 states and D.C.; it does not guarantee every community. Preserve data
  attribution and review catalog packaging and delivery before deployment.
- The current demo requires a shared password. Everyone with access can read
  and edit the same tours; warn visitors not to enter private information.
  Preserve the shared quota and the configured abuse and spending safeguards.
- Treat missing venue information as unknown and clearly identify estimates.
- Keep the initial implementation focused on a working prototype.

# Workflow

- Inspect existing code and instructions before changing anything.
- Make focused changes, validate them, and report any limitations.
- Do not deploy or make cloud changes without the user's approval.
- Use only the AWS profile `sergioacosta.me` for this project.
- Before a commit or push, show its exact contents and destination or message
  and wait for explicit approval.

# Additional project rules

- Keep `web/` and `cdk/` as sibling workspaces with separate configs and dependencies.
  Within `web/src`, keep `app` thin, frontend in `features`, and backend in `server`.
  Create folders only when used.
- Use Jest; web tests use `next/jest` and React Testing Library in `web/tests/`,
  and infrastructure tests live in `cdk/tests/`. Keep the existing coverage thresholds.
- Backend clients reuse the vendored `@musicalerias/api-caller`; do not duplicate
  transport policies or multiply SDK retries.
- Keep infrastructure split by resource domain. Prototype Lambda uses 1 provisioned
  environment on the live alias and scales on demand without reserved concurrency;
  retain logs for no more than 90 days.
