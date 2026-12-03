# edgar-filings-api

A NestJS API that serves company info and SEC filings from [EDGAR](https://www.sec.gov/edgar) for six companies: Apple, Meta, Alphabet, Amazon, Netflix and Goldman Sachs. Filings are fetched at startup, refreshed every 10 minutes and kept in memory, so customer requests never wait on SEC.

It has three endpoints: company lookup by ticker, a company's filings with filters and pagination, and a single filing by accession number. All input and output is validated with Zod.

## Requirements

- **Node.js 20.19+ or 22.12+.** Developed and tested on Node 26.13.1. Check with `node -v`.
- **npm**, which comes with Node.

## Getting started

### 1. Clone and install

```bash
git clone https://github.com/Toshly/edgar-filings-api.git
cd edgar-filings-api
npm ci
```

`npm ci` installs the exact versions in `package-lock.json`.

### 2. Create your `.env`

SEC requires every client to identify itself with a name and an email address in the `User-Agent` header ([SEC's rules](https://www.sec.gov/os/webmaster-faq#developers)). The app reads it from `.env` and **won't start without it**.

Copy the template:

```bash
cp .env.example .env              # macOS, Linux, Git Bash
Copy-Item .env.example .env       # Windows PowerShell
```

Then set your own name and email in `.env`:

```dotenv
SEC_USER_AGENT="Jane Doe jane.doe@example.com"
```

`.env` is in `.gitignore`. Don't commit it.

| Variable | Required | Description |
|---|---|---|
| `SEC_USER_AGENT` | yes | `"<name> <email>"`, sent to SEC with every request. The app checks the format at startup. |
| `PORT` | no | Port to listen on, 1 to 65535. Default `3000`. |

### 3. Start the app

```bash
npm run start:dev
```

On startup the app fetches all six companies from EDGAR before it accepts requests. This takes a few seconds. Each company logs a line like this:

```
[FilingsRefresher] Stored 1000 filings for CIK 0000320193
```

When you see `Nest application successfully started`, try http://localhost:3000/v1/companies/aapl.

**If it doesn't start:**
- `SEC_USER_AGENT ... must be "<name> <email>"`: `.env` is missing, or the value isn't a name followed by an email.
- `PORT ...`: `PORT` in `.env` isn't a whole number from 1 to 65535.
- `Refreshing filings for CIK ... failed`: SEC couldn't be reached, or it rejected the request. Check your connection and that the User-Agent holds a real email. The app still starts; that company's filings answer `503` until a later refresh succeeds.

## Endpoints

All routes are versioned under `/v1`. Errors come back as `{ statusCode, error, message }`.

### `GET /v1/companies/:ticker`

Company info. The ticker is case-insensitive.

```
GET /v1/companies/goog
→ { "cik": "0001652044", "name": "Alphabet Inc.", "tickers": ["GOOGL", "GOOG"] }
```

### `GET /v1/companies/:ticker/filings`

The company's filings, newest first (by filing date, then accession number), 100 per page.

| Query parameter | Example | Description |
|---|---|---|
| `form` | `?form=10-k,8-k` or `?form=10-k&form=8-k` | Form types to include. Case-insensitive, exact match (`10-K` doesn't include `10-K/A`). |
| `fromDate` | `?fromDate=2024-01-01` | Filed on or after this date (`YYYY-MM-DD`). |
| `toDate` | `?toDate=2024-12-31` | Filed on or before this date (`YYYY-MM-DD`). Must not be before `fromDate`. |
| `cursor` | `?cursor=<nextCursor>` | Next page. Send the same filters again. |

```json
{
  "cik": "0000320193",
  "name": "Apple Inc.",
  "tickers": ["AAPL"],
  "fetchedAt": "2026-12-03T15:40:12.345Z",
  "filings": [
    {
      "form": "10-K",
      "filingDate": "2025-10-31",
      "reportDate": "2025-09-27",
      "accessionNumber": "0000320193-25-000079",
      "documentUrl": "https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/aapl-20250927.htm"
    }
  ],
  "nextCursor": "MjAyNS0..."
}
```

- `reportDate` and `documentUrl` are `null` when EDGAR has none.
- `nextCursor` is `null` on the last page.

### `GET /v1/filings/:accessionNumber`

One filing, with every company it's listed under. A filing such as an SC 13G can belong to more than one company.

```
GET /v1/filings/320193-25-79
→ { "companies": [{ "cik": "0000320193", "name": "Apple Inc.", "tickers": ["AAPL"] }],
    "filing": { "form": "10-K", ... } }
```

Leading zeros may be left out of each part (`320193-25-79` = `0000320193-25-000079`), but the dashes are required.

## Scripts

| Command | What it does |
|---|---|
| `npm run start:dev` | Start with reload on file changes |
| `npm run build` | Compile to `dist/` |
| `npm run start:prod` | Run the compiled app (`npm run build` first) |
| `npm run check` | Prettier, type check and lint. Run it before pushing. |
| `npm run format` | Fix formatting |
| `npm run test:e2e` | End-to-end tests (`test/`). EDGAR is stubbed, so no network or `.env` is needed. |
| `npm test` | Unit tests. There are none yet. |

## Things to know

- **Recent filings only.** EDGAR's submissions endpoint lists each company's recent filings: at least a year of filings or 1000 filings, whichever is more. Older filings aren't fetched, so they don't appear in lists and return `404` when looked up.
- **In-memory store.** Every app instance fetches and keeps its own copy, and the data is gone on restart. Each refresh makes six requests to SEC, one at a time, well under SEC's limit of 10 requests per second.
- **Failed refreshes keep old data.** If EDGAR fails for a company, the app keeps serving the last good data and tries again at the next refresh. `fetchedAt` shows how old a company's data is.
- **The company registry is hardcoded.** The companies' CIK, name and tickers live in [`src/companies/company.registry.ts`](src/companies/company.registry.ts) and are not fetched from EDGAR, because they rarely change. Only filings come from EDGAR.
- **Adding or changing a company:** edit the registry. It's checked when the app starts, and the app refuses to start on a bad or duplicate entry.

## Project layout

```
src/
  main.ts                  starts the app
  app.setup.ts             versioning and validation, shared with the e2e tests
  config/env.schema.ts     .env validation
  companies/               company registry and GET /v1/companies/:ticker
  filings/                 EDGAR client, in-memory store, 10-minute refresh, filings endpoints
test/                      e2e tests and the EDGAR stub
```

Request and response validation uses [Zod](https://zod.dev) schemas, in the `*.schemas.ts` files.

## Things I would add

### Data from EDGAR

- **Fetch the company registry instead of hardcoding it.** EDGAR publishes a ticker-to-CIK list, and each company's submissions response already includes its name and tickers, so the registry could be built from data we fetch anyway.
- **Update the store with new filings instead of refetching everything.** Every refresh currently downloads each company's full recent list and replaces it. A better approach would detect new filings on EDGAR and add only those to the stored list.
- **Make older filings available.** EDGAR's recent list holds at least a year of filings or 1000 filings, whichever is more. Older filings sit in separate files linked from the same response.
- **Consider a database instead of the in-memory store.** Data would survive restarts, several app instances could share one copy, and storing older filings would scale better.

### To check with customers or teammates

- **CIK lookup.** Let `GET /v1/companies/:ticker/filings` accept a CIK as well as a ticker.
- **More company info,** such as `exchanges` and `entityType`, both already in EDGAR's response.
- **Page size.** Let customers choose a page size, smaller or larger than today's fixed 100.
- **Sort order.** Change it if another order is more standard or preferred. The cursor is built from the sort key (filing date, then accession number), so it would change too.

### Robustness and quality

- **OpenAPI docs (Swagger),** so customers can explore the API and its parameters.
- **Rate limiting** to protect the API from too many requests.
- **More tests.** Review the e2e tests, and add unit tests, for example for the refresh keeping old data when EDGAR fails, which no test covers yet.

## About this project

I built this project with help of an AI coding assistant (Claude Code). I led the design: the endpoints, what data to store and deliver, validation, filtering, pagination and how to handle EDGAR failures. I reviewed and checked the code and the results along the way.

I aimed to keep development to about 2 hours, not counting research beforehand. "Things I would add" lists what I'd do with more time.
