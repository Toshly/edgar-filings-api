import { z } from 'zod';

// Uppercase letters and digits, optionally with a class suffix such as BRK.B or BF-B.
const TICKER_PATTERN = /^[A-Z][A-Z0-9]{0,9}([.-][A-Z0-9]{1,5})?$/;

// Stored values must already be in their final form: these schemas check and
// never transform, so the registry is delivered exactly as written.
export const tickerSchema = z
  .string()
  .regex(TICKER_PATTERN, 'must be a valid ticker symbol');

export const companySchema = z.strictObject({
  cik: z
    .string()
    .regex(/^\d{10}$/, 'must be a 10-digit CIK with leading zeros'),
  name: z.string().min(1),
  tickers: z.array(tickerSchema).min(1),
});

export type Company = z.infer<typeof companySchema>;

export const companyRegistrySchema = z
  .array(companySchema)
  .min(1)
  .superRefine((companies, ctx) => {
    const seenCiks = new Set<string>();
    const seenTickers = new Set<string>();
    companies.forEach((company, index) => {
      if (seenCiks.has(company.cik)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'cik'],
          message: `duplicate CIK ${company.cik}`,
        });
      }
      seenCiks.add(company.cik);
      for (const ticker of company.tickers) {
        if (seenTickers.has(ticker)) {
          ctx.addIssue({
            code: 'custom',
            path: [index, 'tickers'],
            message: `duplicate ticker ${ticker}`,
          });
        }
        seenTickers.add(ticker);
      }
    });
  });

// Customer input: trimmed and uppercased before it is checked, so "aapl" finds AAPL.
export const tickerParamSchema = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(tickerSchema);
