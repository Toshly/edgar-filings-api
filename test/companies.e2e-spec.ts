import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { type App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { EdgarClient } from '../src/filings/edgar.client';

describe('GET /v1/companies/:ticker (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    // No calls to the real EDGAR API from these tests.
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(EdgarClient)
      .useValue({ fetchRecentFilings: () => Promise.resolve([]) })
      .compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(['AAPL', 'aapl'])('returns Apple for %s', async (ticker) => {
    const res = await request(app.getHttpServer())
      .get(`/v1/companies/${ticker}`)
      .expect(200)
      .expect('Content-Type', /application\/json/);

    expect(res.body).toStrictEqual({
      cik: '0000320193',
      name: 'Apple Inc.',
      tickers: ['AAPL'],
    });
  });

  it('answers 404 for AALP, a ticker that is not in the registry', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/companies/AALP')
      .expect(404)
      .expect('Content-Type', /application\/json/);

    expect(res.body).toStrictEqual({
      statusCode: 404,
      error: 'Not Found',
      message: 'No company found for ticker AALP',
    });
  });
});
