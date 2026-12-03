import { z } from 'zod';
import { tickerSchema } from '../companies/companies.schemas';

// What we store and later deliver to customers. EDGAR's empty strings become null.
export const filingSchema = z.strictObject({
  form: z.string().min(1),
  filingDate: z.iso.date(),
  // Empty in EDGAR for forms that cover no period (8-K, 4, ...).
  reportDate: z.iso.date().nullable(),
  accessionNumber: z.string().regex(/^\d{10}-\d{2}-\d{6}$/),
  // Null when EDGAR lists no primary document for the filing.
  documentUrl: z
    .url({ protocol: /^https$/, hostname: /^www\.sec\.gov$/ })
    .nullable(),
});

export type Filing = z.infer<typeof filingSchema>;

export const companyFilingsSchema = z.strictObject({
  cik: z.string().regex(/^\d{10}$/),
  fetchedAt: z.iso.datetime(),
  filings: z.array(filingSchema),
});

export type CompanyFilings = z.infer<typeof companyFilingsSchema>;

// GET /v1/companies/:ticker/filings
export const companyFilingsResponseSchema = z.strictObject({
  cik: z.string().regex(/^\d{10}$/),
  name: z.string().min(1),
  tickers: z.array(tickerSchema).min(1),
  fetchedAt: z.iso.datetime(),
  filings: z.array(filingSchema),
});

export type CompanyFilingsResponse = z.infer<
  typeof companyFilingsResponseSchema
>;
