import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { type App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { FilingsRefresher } from '../src/filings/filings-refresher.service';
import type {
  CompanyFilingsResponse,
  Filing,
} from '../src/filings/filings.schemas';

// ---- Fixture: what EDGAR's submissions endpoint would return ----

const APPLE_CIK = '0000320193';

interface RawFiling {
  accessionNumber: string;
  form: string;
  filingDate: string;
  reportDate: string;
  primaryDocument: string;
}

const FORMS = ['10-K', '10-Q', '8-K', '4', 'SC 13G/A', '10-K/A'];
const FORMS_WITHOUT_REPORT_DATE = new Set(['8-K', '4']);
const FORMS_WITHOUT_DOCUMENT = new Set(['SC 13G/A']);

function daysBefore(days: number): string {
  return new Date(Date.UTC(2026, 10, 30 - days)).toISOString().slice(0, 10);
}

function rawFiling(i: number, filingDate: string): RawFiling {
  const form = FORMS[i % FORMS.length];
  return {
    accessionNumber: `0000320193-26-${String(1000 + i).padStart(6, '0')}`,
    form,
    filingDate,
    reportDate: FORMS_WITHOUT_REPORT_DATE.has(form) ? '' : filingDate,
    primaryDocument: FORMS_WITHOUT_DOCUMENT.has(form) ? '' : `doc-${i}.htm`,
  };
}

// 250 filings, two per date, stored out of order (7 and 250 share no factor,
// so i * 7 % 250 visits every index once).
const FILING_COUNT = 250;
const BASE_FILINGS: RawFiling[] = Array.from(
  { length: FILING_COUNT },
  (_, n) => {
    const i = (n * 7) % FILING_COUNT;
    return rawFiling(i, daysBefore(Math.floor(i / 2)));
  },
);

function submissionsJson(cik: string, filings: RawFiling[]) {
  return {
    cik: String(Number(cik)),
    name: 'fixture',
    filings: {
      recent: {
        accessionNumber: filings.map((f) => f.accessionNumber),
        form: filings.map((f) => f.form),
        filingDate: filings.map((f) => f.filingDate),
        reportDate: filings.map((f) => f.reportDate),
        primaryDocument: filings.map((f) => f.primaryDocument),
      },
    },
  };
}

// ---- Helpers ----

function isNewestFirst(a: Filing, b: Filing): boolean {
  return (
    a.filingDate > b.filingDate ||
    (a.filingDate === b.filingDate && a.accessionNumber > b.accessionNumber)
  );
}

function expectNewestFirst(filings: Filing[]): void {
  for (let i = 1; i < filings.length; i++) {
    expect(isNewestFirst(filings[i - 1], filings[i])).toBe(true);
  }
}

describe('GET /v1/companies/:ticker/filings (e2e)', () => {
  let app: INestApplication<App>;
  let appleFilings: RawFiling[];

  async function get(
    query: Record<string, string | string[]> = {},
  ): Promise<CompanyFilingsResponse> {
    const res = await request(app.getHttpServer())
      .get('/v1/companies/aapl/filings')
      .query(query)
      .expect(200);
    return res.body as CompanyFilingsResponse;
  }

  async function getAllPages(
    query: Record<string, string> = {},
  ): Promise<CompanyFilingsResponse[]> {
    const pages = [await get(query)];
    while (pages.at(-1)!.nextCursor) {
      pages.push(await get({ ...query, cursor: pages.at(-1)!.nextCursor! }));
    }
    return pages;
  }

  beforeAll(async () => {
    appleFilings = BASE_FILINGS;
    // Stub EDGAR at the network edge, so the real client maps and sorts the data.
    jest.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      const cik = /CIK(\d{10})\.json$/.exec(url)![1];
      const filings = cik === APPLE_CIK ? appleFilings : [];
      return Promise.resolve(Response.json(submissionsJson(cik, filings)));
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = configureApp(moduleRef.createNestApplication({ logger: false }));
    await app.init();
  });

  beforeEach(async () => {
    appleFilings = BASE_FILINGS;
    await app.get(FilingsRefresher).refreshAll();
  });

  afterAll(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  // 1
  it('returns the company and filings with exactly the delivered fields', async () => {
    const body = await get();

    expect(body).toMatchObject({
      cik: '0000320193',
      name: 'Apple Inc.',
      tickers: ['AAPL'],
    });
    expect(Object.keys(body).sort()).toEqual(
      ['cik', 'name', 'tickers', 'fetchedAt', 'filings', 'nextCursor'].sort(),
    );
    for (const filing of body.filings) {
      expect(Object.keys(filing).sort()).toEqual(
        [
          'form',
          'filingDate',
          'reportDate',
          'accessionNumber',
          'documentUrl',
        ].sort(),
      );
    }
  });

  // 2
  it('sorts newest first, by filing date and then accession number', async () => {
    const filings = (await getAllPages()).flatMap((page) => page.filings);

    expect(filings).toHaveLength(FILING_COUNT);
    // The fixture has two filings per date, so the tiebreak is exercised.
    expect(filings[0].filingDate).toBe(filings[1].filingDate);
    expectNewestFirst(filings);
  });

  // 6
  it('delivers null for an empty report date or primary document', async () => {
    const raw = new Map(appleFilings.map((f) => [f.accessionNumber, f]));
    const filings = (await getAllPages()).flatMap((page) => page.filings);

    for (const filing of filings) {
      const source = raw.get(filing.accessionNumber)!;
      expect(filing.reportDate).toBe(source.reportDate || null);
      expect(filing.documentUrl).toBe(
        source.primaryDocument
          ? `https://www.sec.gov/Archives/edgar/data/320193/${filing.accessionNumber.replaceAll('-', '')}/${source.primaryDocument}`
          : null,
      );
    }
    expect(filings.some((f) => f.reportDate === null)).toBe(true);
    expect(filings.some((f) => f.documentUrl === null)).toBe(true);
  });

  // 8
  it('filters on several forms, as a list or as repeated parameters', async () => {
    const asList = await get({ form: '8-k,10-k' });
    const repeated = await get({ form: ['8-k', '10-k'] });

    expect(repeated.filings).toEqual(asList.filings);
    expect(new Set(asList.filings.map((f) => f.form))).toEqual(
      new Set(['8-K', '10-K']),
    );
    expect(asList.filings).toHaveLength(
      appleFilings.filter((f) => f.form === '8-K' || f.form === '10-K').length,
    );
  });

  // 9
  it('matches a form with a space and a slash, given in lowercase', async () => {
    const body = await get({ form: 'sc 13g/a' });

    expect(body.filings.length).toBeGreaterThan(0);
    expect(body.filings).toHaveLength(
      appleFilings.filter((f) => f.form === 'SC 13G/A').length,
    );
    expect(body.filings.every((f) => f.form === 'SC 13G/A')).toBe(true);
  });

  // 13
  it('includes filings on fromDate and on toDate', async () => {
    const fromDate = daysBefore(20);
    const toDate = daysBefore(10);
    const body = await get({ fromDate, toDate });

    const dates = body.filings.map((f) => f.filingDate);
    expect(dates).toContain(fromDate);
    expect(dates).toContain(toDate);
    expect(dates.every((d) => d >= fromDate && d <= toDate)).toBe(true);
    expect(body.filings).toHaveLength(
      appleFilings.filter(
        (f) => f.filingDate >= fromDate && f.filingDate <= toDate,
      ).length,
    );
  });

  // 15
  it('answers 400 when toDate is before fromDate', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/companies/aapl/filings')
      .query({ fromDate: '2024-12-31', toDate: '2024-01-01' })
      .expect(400);

    expect(res.body).toMatchObject({ statusCode: 400, error: 'Bad Request' });
    expect(res.body.message).toEqual(
      expect.arrayContaining([
        expect.stringContaining('must not be before fromDate'),
      ]),
    );
  });

  // 18
  it('applies form, fromDate and toDate together', async () => {
    const fromDate = daysBefore(60);
    const toDate = daysBefore(30);
    const body = await get({ form: '10-q', fromDate, toDate });

    const expected = appleFilings.filter(
      (f) =>
        f.form === '10-Q' && f.filingDate >= fromDate && f.filingDate <= toDate,
    );
    expect(expected.length).toBeGreaterThan(0);
    expect(body.filings.map((f) => f.accessionNumber).sort()).toEqual(
      expected.map((f) => f.accessionNumber).sort(),
    );
  });

  // 19
  it('caps the first page at 100 filings and returns a cursor', async () => {
    const body = await get();

    expect(body.filings).toHaveLength(100);
    expect(body.nextCursor).toEqual(expect.any(String));
  });

  // 20
  it('visits every filing once, in order, when following nextCursor', async () => {
    const pages = await getAllPages();
    const filings = pages.flatMap((page) => page.filings);

    expect(pages.map((page) => page.filings.length)).toEqual([100, 100, 50]);
    expect(pages.at(-1)!.nextCursor).toBeNull();
    expect(new Set(filings.map((f) => f.accessionNumber))).toEqual(
      new Set(appleFilings.map((f) => f.accessionNumber)),
    );
    expect(filings).toHaveLength(FILING_COUNT);
    expectNewestFirst(filings);
  });

  // 23
  it('keeps a cursor valid when a refresh adds new filings', async () => {
    const before = (await getAllPages()).flatMap((page) => page.filings);
    const firstPage = await get();

    // New filings arrive, newer than everything already stored.
    const newFilings = [1, 2, 3].map((n) =>
      rawFiling(900_000 + n, '2026-12-02'),
    );
    appleFilings = [...newFilings, ...BASE_FILINGS];
    await app.get(FilingsRefresher).refreshAll();

    const rest: Filing[] = [];
    let cursor = firstPage.nextCursor;
    while (cursor) {
      const page = await get({ cursor });
      rest.push(...page.filings);
      cursor = page.nextCursor;
    }

    // No new filing leaks into later pages, and nothing is skipped or repeated.
    expect([...firstPage.filings, ...rest]).toEqual(before);
    // The refresh did happen: a fresh first page starts with the new filings.
    const fresh = await get();
    expect(fresh.filings.slice(0, 3).map((f) => f.accessionNumber)).toEqual(
      newFilings.map((f) => f.accessionNumber).reverse(),
    );
  });
});
