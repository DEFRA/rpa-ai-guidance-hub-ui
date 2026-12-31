# rpa-ai-guidance-hub-ui

[![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_rpa-ai-guidance-hub-ui&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=DEFRA_rpa-ai-guidance-hub-ui)
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_rpa-ai-guidance-hub-ui&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=DEFRA_rpa-ai-guidance-hub-ui)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=DEFRA_rpa-ai-guidance-hub-ui&metric=coverage)](https://sonarcloud.io/summary/new_code?id=DEFRA_rpa-ai-guidance-hub-ui)

Frontend service for the RPA Guidance Hub, built on the Core Delivery Platform.

- [Requirements](#requirements)
  - [Node.js](#nodejs)
- [Quick Start](#quick-start)
  - [Local Development](#local-development-quick-start)
  - [Production Setup with Entra ID](#production-setup-with-entra-id)
- [Authentication](#authentication)
  - [Entra ID (default)](#entra-id-default)
  - [Local Development](#local-development-auth)
- [Environment Variables Reference](#environment-variables-reference)
- [Server-side Caching](#server-side-caching)
- [Redis](#redis)
- [Local Development](#local-development)
  - [Setup](#setup)
  - [Development](#development)
  - [Production](#production)
  - [Npm scripts](#npm-scripts)
  - [Update dependencies](#update-dependencies)
  - [Formatting](#formatting)
    - [Windows prettier issue](#windows-prettier-issue)
- [Docker](#docker)
  - [Development image](#development-image)
  - [Production image](#production-image)
  - [Docker Compose](#docker-compose)
  - [Dependabot](#dependabot)
  - [SonarCloud](#sonarcloud)
- [Licence](#licence)
  - [About the licence](#about-the-licence)

## Requirements

### Node.js

This project requires Node.js >=24.

Please install Node Version Manager [nvm](https://github.com/creationix/nvm)

To use the correct version of Node.js for this application, via nvm:

```bash
cd rpa-ai-guidance-hub-ui
nvm use
```

## Quick Start

### Local Development

```bash
# 1. Install dependencies
npm install

# 2. Create .env file for local development
# Set SESSION_COOKIE_PASSWORD to a random string of at least 32 characters
cp .env.example .env

# 3. Start the Entra ID stub, from a clone of rpa-ai-guidance-hub-dev
# (or set AUTH_PROVIDER=local in .env to sign in without it)
docker compose up -d aice-entra-stub

# 4. Start the dev server
npm run dev
```

The application will be running on `http://localhost:3000`.

### Production Setup with Entra ID

```bash
# 1. Install dependencies
npm install

# 2. Create .env file
cp .env.example .env

# 3. Configure Entra ID in .env
# Set these required values:
# - SESSION_COOKIE_PASSWORD to a random string of at least 32 characters
# - ENTRA_TENANT_ID=your-tenant-guid
# - ENTRA_CLIENT_ID=your-client-id
# - ENTRA_CLIENT_AUTH=secret, with ENTRA_CLIENT_SECRET=your-client-secret
#   (or ENTRA_CLIENT_AUTH=federated on CDP - see Client authentication)
# - ENTRA_REDIRECT_HOST=https://your-production-domain.gov.uk
# - AUTH_PROVIDER=entra

# 4. Start in production mode
npm start
```

For detailed configuration information, see [Authentication](#authentication) and [Environment Variables Reference](#environment-variables-reference).

## Authentication

The application supports two authentication providers controlled by the `AUTH_PROVIDER` environment variable:

### Entra ID (default)

**Entra ID** (Microsoft Azure AD) is the default authentication provider and is used for production environments.

#### Client authentication

`ENTRA_CLIENT_AUTH` controls how the app authenticates itself to Entra's token endpoint:

- `secret` (default) - sends `ENTRA_CLIENT_SECRET`.
- `federated` - sends a short-lived web identity token from AWS STS (`GetWebIdentityToken`) as a client assertion, which the app registration trusts via a federated identity credential. No secret is held. The STS call uses the ambient AWS credentials (the ECS task role on CDP) and `AWS_REGION`.

For `federated`, the app registration's federated credential must match the STS token:
- **Issuer** - the account's STS issuer, `CDP_JWT_ISSUER` (set automatically on CDP)
- **Audience** - `ENTRA_FEDERATED_AUDIENCE` (default `rpa_ai_guidance_hub_ui`)
- **Subject** - the AWS identity making the call (the service's task role)

The app fails to start if `secret` is chosen without `ENTRA_CLIENT_SECRET`.

#### Calling the guidance API

Entra is only used for user sign-in. Requests to the guidance API are authenticated separately, controlled by `GUIDANCE_API_AUTH`:

- `none` (default) - no `Authorization` header, for local development.
- `web-identity` - sends a web identity token from AWS STS as a bearer token. It is requested for the API's own audience, `GUIDANCE_API_AUDIENCE` (default `rpa_ai_guidance_hub_api`), never the Entra one, so a token sent to the API cannot be used as this app's Entra client assertion. The API must verify the issuer (`CDP_JWT_ISSUER`), the audience and the subject (this service's task role).

Each audience has its own cached token. `WEB_IDENTITY_TOKEN_DURATION_SECONDS` and `WEB_IDENTITY_TOKEN_EARLY_REFRESH_MS` apply to all of them.

#### Entra ID stub

[aice-entra-stub](https://github.com/DEFRA/aice-entra-stub) stands in for Entra ID, so the app runs its real Entra sign-in without a real account. The sign-in page lists made-up users, each with different roles, and asks for no password. Only configuration changes: `ENTRA_AUTHORITY_HOST` points at the stub.

- **Locally** it is the default: `.env.example` points at the stub [rpa-ai-guidance-hub-dev](https://github.com/DEFRA/rpa-ai-guidance-hub-dev) runs at `http://aice-entra-stub.localhost:3010`, with the made-up secret in its clients file. There, `docker compose up -d aice-entra-stub` starts the stub alone.
- **On CDP** keep `ENTRA_CLIENT_AUTH=federated`. Set `ENTRA_FEDERATED_AUDIENCE=aice-entra-stub` first, then `ENTRA_AUTHORITY_HOST` to the stub's URL with no trailing slash, so the stub is never sent a token real Entra would accept. People can't sign in with their own accounts in an environment that uses the stub.

Anyone who can reach the stub can sign in as any of its users, so the app refuses to start on `prod` or `ext-test` unless `ENTRA_AUTHORITY_HOST` is `https://login.microsoftonline.com`.

### Perf test sign-in

The k6 suite ([rpa-ai-guidance-hub-perf-tests](https://github.com/DEFRA/rpa-ai-guidance-hub-perf-tests)) can't complete a real Entra sign-in. It signs in through the [Entra ID stub](#entra-id-stub) where the app uses it. Where the app uses real Entra on CDP, it signs in with a shared secret instead. This is a stopgap until every environment that runs the suite uses the stub.

With `AUTH_PROVIDER=entra`, `GET /login` signs in a fixed perf test user (`perf-test-user`, with `Hub.Viewer`, `Hub.Editor` and `Hub.Admin`) when all of these are true:

- `CDP_ENVIRONMENT` is `dev`, `test` or `perf-test`
- `PERF_TEST_SIGN_IN_ENABLED` is `true`
- `PERF_TEST_SIGN_IN_SECRET` is set (at least 32 characters)
- the request's `x-perf-test-sign-in-secret` header matches it

Otherwise `/login` starts the Entra sign-in as usual, so people can still sign in on perf-test. A header with the wrong value is logged as `perf_test_sign_in_rejected`. The header is redacted from production logs.

Set the same value as a CDP Portal secret in two places: on this service and on the test suite, in each environment that runs it. Set `PERF_TEST_SIGN_IN_ENABLED=true` on this service there too. If the flag is on or the secret is set in any other environment, or the flag is on without the secret, the app refuses to start.

### Local Development

**Local** authentication is available for development purposes only and should never be used in production.

To use local authentication for development, set:

```bash
AUTH_PROVIDER=local
```

When using local authentication:
- The Entra ID configuration variables (`ENTRA_*`) are optional
- Users can access the application without requiring actual Entra credentials
- Sessions still use the same cookie-based mechanism as Entra authentication
- Roles assigned to the mock user can be customized using `DEV_USER_ROLES` (comma-separated, e.g. `DEV_USER_ROLES=Hub.Editor,Hub.Viewer`)

#### When to Use

- Local development without the [Entra ID stub](#entra-id-stub)
- Running tests that don't require external authentication
- CI/CD environments where Entra configuration is not available

## Environment Variables Reference

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `SERVICE_VERSION` | No | `null` | Service version (injected by CDP environments) |
| `CDP_ENVIRONMENT` | Yes | none | The CDP environment (e.g. `perf-test`), set in each environment's CDP app config. The app fails to start without it: set `local` outside CDP |
| `AUTH_PROVIDER` | No | `entra` | Authentication provider: `entra` (default) or `local` |
| `ENTRA_TENANT_ID` | Yes* | `null` | Entra ID tenant GUID that issues tokens for this app registration (e.g., `00000000-0000-0000-0000-000000000000`) |
| `ENTRA_CLIENT_ID` | Yes* | `null` | Entra ID application (client) ID registered for this portal |
| `ENTRA_CLIENT_AUTH` | No | `secret` | `secret` or `federated` - see [Client authentication](#client-authentication) |
| `ENTRA_CLIENT_SECRET` | When `secret`† | `null` | Entra ID application client secret |
| `ENTRA_FEDERATED_AUDIENCE` | No | `rpa_ai_guidance_hub_ui` | Audience requested for the STS web identity token used as the client assertion - must match the app registration's federated credential |
| `WEB_IDENTITY_TOKEN_DURATION_SECONDS` | No | `300` | Lifetime requested for STS web identity tokens (60-3600) |
| `WEB_IDENTITY_TOKEN_EARLY_REFRESH_MS` | No | `60000` | Fetch a new STS web identity token this long before the cached one expires |
| `GUIDANCE_API_AUTH` | No | `none` | `none` or `web-identity` - see [Calling the guidance API](#calling-the-guidance-api) |
| `GUIDANCE_API_AUDIENCE` | No | `rpa_ai_guidance_hub_api` | Audience requested for the STS web identity token sent to the guidance API |
| `ENTRA_AUTHORITY_HOST` | No | `https://login.microsoftonline.com` | Entra authority host used to build authorization endpoints. Can be an [Entra ID stub](#entra-id-stub), except on `prod` and `ext-test`, where the app refuses to start |
| `ENTRA_REDIRECT_HOST` | Yes* | `null` | Base URL for the OIDC redirect URI `<host>/login/callback`, which must match the app registration (e.g., `http://localhost:3000` for dev, `https://your-domain.gov.uk` for prod) |
| `ENTRA_USE_REFRESH_TOKENS` | No | `false` | Refresh the Entra access token when it expires (about an hour), so a session lasts until `SESSION_AUTH_COOKIE_TTL`. When false, users are signed out at access token expiry |
| `ENTRA_REFRESH_TOKEN_ACQUISITION_TIMEOUT` | No | `5000` | Timeout in milliseconds for requests to the Entra token endpoint |
| `DEV_USER_ROLES` | No | `null` | Comma-separated roles assigned to the local mock user when `AUTH_PROVIDER=local` (defaults to no roles if unset) |
| `PERF_TEST_SIGN_IN_SECRET` | No | `null` | Lets the perf test suite sign in on perf-test - see [Perf test sign-in](#perf-test-sign-in). At least 32 characters. The app refuses to start if it is set outside perf-test |
| `FEATURE_SBI_BOOKMARKS` | No | `false` | Whether a guide can be bookmarked to an SBI as well as to a case ID. When false, the SBI choices are shown, disabled. Turn it on in the guidance API too, which otherwise refuses SBIs |
| `FEATURE_GUIDE_MANAGEMENT` | No | `false` | Whether administrators get the guide management pages (`/admin/guides`) |
| `CDP_UPLOADER_BULK_MAX_FILE_SIZE` | No | `500000000` | Largest zip file of guides, in bytes, that can be uploaded in bulk |

**\* Required when `AUTH_PROVIDER=entra` and `NODE_ENV=production`. Optional for development/test environments.**

**† Required in every environment when `AUTH_PROVIDER=entra` and `ENTRA_CLIENT_AUTH=secret` - the app fails at config load without it. Not needed with `AUTH_PROVIDER=local` or `ENTRA_CLIENT_AUTH=federated`.**

See `.env.example` for a complete list of all configurable variables and their documentation.

## Sessions and cookies

| Cookie | Holds | Lifetime |
| --- | --- | --- |
| `userSessionCookie` | The id of the signed-in user's server-side session (profile and Entra tokens). Keeps the user signed in | `SESSION_AUTH_COOKIE_TTL`, default 8 hours, counted from sign-in |
| `session` | In-progress form data | `SESSION_COOKIE_TTL`, default 4 hours |

The server-side entries expire after `SESSION_AUTH_CACHE_TTL` (default 8 hours) and `SESSION_CACHE_TTL` (default 4 hours). Every TTL is in milliseconds, and the two cache TTLs cannot exceed 7 days (604800000).

Both cookies are `HttpOnly`. Both are `SameSite=Lax`, so they are still sent when the user arrives from another site, such as Entra's redirect back to the service or a link from an email.

Sign-in lasts a fixed time from the moment the user signs in, not from their last activity. With `ENTRA_USE_REFRESH_TOKENS=true` the access token is refreshed silently inside that window.

Signing out (`/logout`) clears both local sessions, then redirects to Entra's end-session endpoint so the user is also signed out of Entra. `<ENTRA_REDIRECT_HOST>/` must be registered as a logout URL on the Entra app registration.

## Server-side Caching

We use Catbox for server-side caching. By default the service will use CatboxRedis when deployed and CatboxMemory for
local development.
You can override the default behaviour by setting the `SESSION_CACHE_ENGINE` environment variable to either `redis` or
`memory`.

Please note: CatboxMemory (`memory`) is _not_ suitable for production use! The cache will not be shared between each
instance of the service and it will not persist between restarts.

## Redis

Redis is an in-memory key-value store. Every instance of a service has access to the same Redis key-value store similar
to how services might have a database (or MongoDB). All frontend services are given access to a namespaced prefixed that
matches the service name. e.g. `my-service` will have access to everything in Redis that is prefixed with `my-service`.

If your service does not require a session cache to be shared between instances or if you don't require Redis, you can
use the in-memory cache, set `SESSION_CACHE_ENGINE=memory`. It is not suitable for production.

## Proxy

Proxying is handled at the infrastructure level via the `NODE_USE_ENV_PROXY` environment variable, rather than the
application setting up a global `undici` `ProxyAgent` dispatcher itself. When enabled, Node's built-in `fetch`
(and anything built on `undici`) will automatically pick up the standard `HTTP_PROXY`/`HTTPS_PROXY`/`NO_PROXY`
environment variables.

`NODE_USE_ENV_PROXY` is set to `true` by default when deployed to the platform.

## Local Development

### Setup

Install application dependencies:

```bash
npm install
```

### Git hooks

Install git hooks (optional)

```bash
npm run git:setup-hooks
```

### Development

To run the frontend:
```bash
npm run dev
```

The frontend runs on `http://localhost:3000`.

### Production

To mimic the application running in `production` mode locally run:

```bash
npm start
```

### Npm scripts

All available Npm scripts can be seen in [package.json](./package.json)
To view them in your command line run:

```bash
npm run
```

### Linting & Formatting

Lint the codebase:

```bash
npm run lint
```

Fix linting issues:

```bash
npm run lint:js:fix
```

### Testing

Run lint, the build and the tests:

```bash
npm test
```

Tests take their expected values from `tests/fixtures/`, never from `src/`. A
test that took them from the code it checks would agree with that code
whatever it said.

- **Messages** (errors, empty lists, statuses, notifications) are in
  `tests/fixtures/messages.js`, under the same names as the source objects.
  When you change a message's words in `src/`, the tests that find it fail
  until you change them in the fixture too. That's one edit, and it confirms
  the change was meant. A new message needs its words in the fixture and a
  test that finds it.
- **API responses** come from the factories in `tests/fixtures/` (for
  example `guidance-api.js`), so one place owns each response's shape. Lint
  stops a test from stubbing a body of its own.

### Update dependencies

To update dependencies use [npm-check-updates](https://github.com/raineorshine/npm-check-updates):

> The following script is a good start. Check out all the options on
> the [npm-check-updates](https://github.com/raineorshine/npm-check-updates)

```bash
ncu --interactive --format group
```

## Docker

### Development image

> [!TIP]
> For Apple Silicon users, you may need to add `--platform linux/amd64` to the `docker run` command to ensure
> compatibility fEx: `docker build --platform=linux/arm64 --no-cache --tag rpa-ai-guidance-hub-ui`

Build:

```bash
docker build --target development --no-cache --tag rpa-ai-guidance-hub-ui:development .
```

Run:

```bash
docker run -p 3000:3000 rpa-ai-guidance-hub-ui:development
```

### Production image

Build:

```bash
docker build --no-cache --tag rpa-ai-guidance-hub-ui .
```

Run:

```bash
docker run -p 3000:3000 rpa-ai-guidance-hub-ui
```

### Docker Compose

A local environment with:

- Redis
- MongoDB
- This service.

```bash
docker compose up --build -d
```

To debug on `localhost:9229`:

```bash
docker compose -f compose.yaml -f compose.debug.yaml up --build
```

### Dependabot

Dependabot raises weekly grouped updates, configured in [.github/dependabot.yml](.github/dependabot.yml).

### SonarCloud

Instructions for setting up SonarCloud can be found in [sonar-project.properties](./sonar-project.properties).

## Licence

THIS INFORMATION IS LICENSED UNDER THE CONDITIONS OF THE OPEN GOVERNMENT LICENCE found at:

<http://www.nationalarchives.gov.uk/doc/open-government-licence/version/3>

The following attribution statement MUST be cited in your products and applications when using this information.

> Contains public sector information licensed under the Open Government license v3

### About the licence

The Open Government Licence (OGL) was developed by the Controller of Her Majesty's Stationery Office (HMSO) to enable
information providers in the public sector to license the use and re-use of their information under a common open
licence.

It is designed to encourage use and re-use of information freely and flexibly, with only a few conditions.
