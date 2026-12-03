import { z } from 'zod';
import type { Filing } from './filings.schemas';

// A cursor points at the last filing of a page, by the sort key (filingDate, accessionNumber).
// Clients get it as an opaque base64url string and send it back unchanged.
export interface FilingsCursor {
  filingDate: string;
  accessionNumber: string;
}

const DECODED_PATTERN = /^(\d{4}-\d{2}-\d{2})_(\d{10}-\d{2}-\d{6})$/;

export function encodeCursor({
  filingDate,
  accessionNumber,
}: FilingsCursor): string {
  return Buffer.from(`${filingDate}_${accessionNumber}`).toString('base64url');
}

export const cursorSchema = z
  .string()
  .max(64)
  .transform((value, ctx): FilingsCursor => {
    const match = DECODED_PATTERN.exec(
      Buffer.from(value, 'base64url').toString('utf8'),
    );
    if (!match || !z.iso.date().safeParse(match[1]).success) {
      ctx.addIssue({ code: 'custom', message: 'is not a valid cursor' });
      return z.NEVER;
    }
    return { filingDate: match[1], accessionNumber: match[2] };
  });

/** True if the filing comes after the cursor in newest-first order. */
export function isAfterCursor(filing: Filing, cursor: FilingsCursor): boolean {
  return (
    filing.filingDate < cursor.filingDate ||
    (filing.filingDate === cursor.filingDate &&
      filing.accessionNumber < cursor.accessionNumber)
  );
}
