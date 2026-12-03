import { z } from 'zod';
import { companySchema, tickerSchema } from '../companies/companies.schemas';
import { cursorSchema } from './filings.cursor';

export const FILINGS_PAGE_SIZE = 100;

// EDGAR's dashed form: filer CIK, year, sequence. Example: 0000320193-24-000123.
const ACCESSION_NUMBER_PATTERN = /^\d{10}-\d{2}-\d{6}$/;

// What we store and later deliver to customers. EDGAR's empty strings become null.
export const filingSchema = z.strictObject({
  form: z.string().min(1),
  filingDate: z.iso.date(),
  // Empty in EDGAR for forms that cover no period (8-K, 4, ...).
  reportDate: z.iso.date().nullable(),
  accessionNumber: z.string().regex(ACCESSION_NUMBER_PATTERN),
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

// Free text, so form types EDGAR adds later work too (10-K, SC 13G/A, DEF 14A, ...).
// The limits only keep requests reasonable.
const MAX_FORM_LENGTH = 30;
const MAX_FORMS = 20;

// Accepts ?form=8-k&form=10-k and ?form=8-k,10-k. Values are trimmed,
// uppercased (EDGAR writes forms in capitals) and deduplicated.
const formListSchema = z
  .union([z.string(), z.array(z.string())])
  .transform((value) => [
    ...new Set(
      [value]
        .flat()
        .flatMap((part) => part.split(','))
        .map((form) => form.trim().toUpperCase())
        .filter((form) => form.length > 0),
    ),
  ])
  .pipe(
    z
      .array(z.string().max(MAX_FORM_LENGTH))
      .min(1, 'must name at least one form type')
      .max(MAX_FORMS, `can name at most ${MAX_FORMS} form types`),
  );

// Plain calendar dates (YYYY-MM-DD), compared with EDGAR's filingDate as strings:
// no time of day and no time zones involved.
const filingDateFilterSchema = z.iso.date('must be a date as YYYY-MM-DD');

// Strict, so a mistyped filter (?forms=) is a 400 rather than silently ignored.
export const filingsQuerySchema = z
  .strictObject({
    form: formListSchema.optional(),
    // Both inclusive; either, both or neither may be sent.
    fromDate: filingDateFilterSchema.optional(),
    toDate: filingDateFilterSchema.optional(),
    // nextCursor from the previous page.
    cursor: cursorSchema.optional(),
  })
  .refine(
    ({ fromDate, toDate }) => !fromDate || !toDate || fromDate <= toDate,
    { message: 'must not be before fromDate', path: ['toDate'] },
  );

export type FilingsQuery = z.infer<typeof filingsQuerySchema>;

// GET /v1/companies/:ticker/filings
export const companyFilingsResponseSchema = z.strictObject({
  cik: z.string().regex(/^\d{10}$/),
  name: z.string().min(1),
  tickers: z.array(tickerSchema).min(1),
  fetchedAt: z.iso.datetime(),
  filings: z.array(filingSchema).max(FILINGS_PAGE_SIZE),
  // Send as ?cursor= for the next page; null on the last page.
  nextCursor: z.string().nullable(),
});

export type CompanyFilingsResponse = z.infer<
  typeof companyFilingsResponseSchema
>;

// GET /v1/filings/:accessionNumber
// Each part may drop its leading zeros (320193-24-123); they are filled back in.
// The dashes are required: without them the parts can't be told apart.
const ACCESSION_PART_WIDTHS = [10, 2, 6];
const SHORT_ACCESSION_NUMBER_PATTERN = /^\d{1,10}-\d{1,2}-\d{1,6}$/;

export const accessionNumberParamSchema = z
  .string()
  .trim()
  .regex(
    SHORT_ACCESSION_NUMBER_PATTERN,
    'must be an accession number such as 0000320193-24-000123',
  )
  .transform((value) =>
    value
      .split('-')
      .map((part, i) => part.padStart(ACCESSION_PART_WIDTHS[i], '0'))
      .join('-'),
  )
  .pipe(z.string().regex(ACCESSION_NUMBER_PATTERN));

// A filing can be listed under several of our companies (for example an SC 13G
// Goldman Sachs files about Apple), so every one of them is returned.
export const filingLookupResponseSchema = z.strictObject({
  companies: z.array(companySchema).min(1),
  filing: filingSchema,
});

export type FilingLookupResponse = z.infer<typeof filingLookupResponseSchema>;
