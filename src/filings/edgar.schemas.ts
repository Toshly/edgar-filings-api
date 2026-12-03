import { z } from 'zod';

// The part of https://data.sec.gov/submissions/CIK##########.json we read.
// filings.recent is columnar: entry i of every array describes the same filing.
// z.object() ignores the many fields we don't use.
const recentFilingsSchema = z
  .object({
    accessionNumber: z.array(z.string()),
    form: z.array(z.string()),
    filingDate: z.array(z.string()),
    reportDate: z.array(z.string()),
    primaryDocument: z.array(z.string()),
  })
  .refine(
    (recent) =>
      Object.values(recent).every(
        (column) => column.length === recent.accessionNumber.length,
      ),
    'filings.recent columns have different lengths',
  );

export const edgarSubmissionsSchema = z.object({
  // EDGAR writes the CIK without leading zeros here.
  cik: z.string().regex(/^\d+$/),
  filings: z.object({ recent: recentFilingsSchema }),
});

export type EdgarSubmissions = z.infer<typeof edgarSubmissionsSchema>;
