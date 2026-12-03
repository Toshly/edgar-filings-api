import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { type App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import type {
  CompanyFilingsResponse,
  FilingLookupResponse,
} from '../src/filings/filings.schemas';
import { stubEdgarFetch, type RawFiling } from './edgar-stub';

// ---- Fixture: what EDGAR's submissions endpoint would return ----

const APPLE = {
  cik: '0000320193',
  name: 'Apple Inc.',
  tickers: ['AAPL'],
};
const GOLDMAN = {
  cik: '0000886982',
  name: 'GOLDMAN SACHS GROUP INC',
  tickers: ['GS'],
};

const APPLE_10K: RawFiling = {
  accessionNumber: '0000320193-26-000101',
  form: '10-K',
  filingDate: '2026-10-31',
  reportDate: '2026-09-26',
  primaryDocument: 'aapl-20260926.htm',
};
// No report date and no primary document: both are delivered as null.
const APPLE_SC13GA: RawFiling = {
  accessionNumber: '0000320193-26-000102',
  form: 'SC 13G/A',
  filingDate: '2026-11-10',
  reportDate: '',
  primaryDocument: '',
};
const GOLDMAN_10Q: RawFiling = {
  accessionNumber: '0000886982-26-000040',
  form: '10-Q',
  filingDate: '2026-11-03',
  reportDate: '2026-09-30',
  primaryDocument: 'gs-20260930.htm',
};
// Filed by Goldman about its Apple stake: EDGAR lists it under both companies.
const SHARED_SC13G: RawFiling = {
  accessionNumber: '0000886982-26-000050',
  form: 'SC 13G',
  filingDate: '2026-11-14',
  reportDate: '',
  primaryDocument: 'gs-aapl-13g.htm',
};

const FILINGS_BY_CIK: Record<string, RawFiling[]> = {
  [APPLE.cik]: [APPLE_10K, APPLE_SC13GA, SHARED_SC13G],
  [GOLDMAN.cik]: [GOLDMAN_10Q, SHARED_SC13G],
};

describe('GET /v1/filings/:accessionNumber (e2e)', () => {
  let app: INestApplication<App>;

  async function lookUp(
    accessionNumber: string,
  ): Promise<FilingLookupResponse> {
    const res = await request(app.getHttpServer())
      .get(`/v1/filings/${accessionNumber}`)
      .expect(200)
      .expect('Content-Type', /application\/json/);
    return res.body as FilingLookupResponse;
  }

  beforeAll(async () => {
    stubEdgarFetch((cik) => FILINGS_BY_CIK[cik] ?? []);

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = configureApp(moduleRef.createNestApplication({ logger: false }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  // 1
  it('returns the company and the filing with exactly the delivered fields', async () => {
    const body = await lookUp(APPLE_10K.accessionNumber);

    expect(body).toStrictEqual({
      companies: [APPLE],
      filing: {
        form: '10-K',
        filingDate: '2026-10-31',
        reportDate: '2026-09-26',
        accessionNumber: '0000320193-26-000101',
        documentUrl:
          'https://www.sec.gov/Archives/edgar/data/320193/000032019326000101/aapl-20260926.htm',
      },
    });
  });

  // 2
  it.each([
    ['a filing with every field set', APPLE_10K],
    ['a filing with null report date and document URL', APPLE_SC13GA],
  ])(
    'returns the same filing as the company filings endpoint for %s',
    async (_, raw) => {
      const list = await request(app.getHttpServer())
        .get('/v1/companies/aapl/filings')
        .expect(200);
      const fromList = (list.body as CompanyFilingsResponse).filings.find(
        (f) => f.accessionNumber === raw.accessionNumber,
      );

      const body = await lookUp(raw.accessionNumber);

      expect(fromList).toBeDefined();
      expect(body.filing).toStrictEqual(fromList);
    },
  );

  it('delivers null, not "", for an empty report date and primary document', async () => {
    const body = await lookUp(APPLE_SC13GA.accessionNumber);

    expect(body.filing.reportDate).toBeNull();
    expect(body.filing.documentUrl).toBeNull();
  });

  // 4
  it('fills in missing leading zeros in each part', async () => {
    const full = await lookUp('0000320193-26-000101');
    const short = await lookUp('320193-26-101');

    expect(short).toStrictEqual(full);
    expect(short.filing.accessionNumber).toBe('0000320193-26-000101');
  });

  // 9
  it('returns a filing listed under several companies once, with every company', async () => {
    const body = await lookUp(SHARED_SC13G.accessionNumber);

    expect(body).toStrictEqual({
      // Sorted by CIK.
      companies: [APPLE, GOLDMAN],
      filing: {
        form: 'SC 13G',
        filingDate: '2026-11-14',
        reportDate: null,
        accessionNumber: '0000886982-26-000050',
        // The first company's CIK; SEC serves the document under either.
        documentUrl:
          'https://www.sec.gov/Archives/edgar/data/320193/000088698226000050/gs-aapl-13g.htm',
      },
    });
  });
});
