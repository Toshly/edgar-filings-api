import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema';
import { edgarSubmissionsSchema, type EdgarSubmissions } from './edgar.schemas';
import { filingSchema, type Filing } from './filings.schemas';

const SUBMISSIONS_URL = 'https://data.sec.gov/submissions';
const ARCHIVES_URL = 'https://www.sec.gov/Archives/edgar/data';
const REQUEST_TIMEOUT_MS = 15_000;

@Injectable()
export class EdgarClient {
  private readonly userAgent: string;

  constructor(config: ConfigService<Env, true>) {
    this.userAgent = config.get('SEC_USER_AGENT', { infer: true });
  }

  /** Fetches a company's recent filings. Throws on any HTTP, network or schema error. */
  async fetchRecentFilings(cik: string): Promise<Filing[]> {
    const response = await fetch(`${SUBMISSIONS_URL}/CIK${cik}.json`, {
      headers: {
        'User-Agent': this.userAgent,
        'Accept-Encoding': 'gzip, deflate',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`EDGAR answered ${response.status} for CIK ${cik}`);
    }

    const submissions = edgarSubmissionsSchema.parse(await response.json());
    if (Number(submissions.cik) !== Number(cik)) {
      throw new Error(
        `EDGAR returned CIK ${submissions.cik} when asked for ${cik}`,
      );
    }
    return toFilings(cik, submissions).sort(newestFirst);
  }
}

// filingDate (YYYY-MM-DD) and accessionNumber (fixed-width digits) both sort
// correctly as strings. Newest first, like EDGAR.
function newestFirst(a: Filing, b: Filing): number {
  return (
    b.filingDate.localeCompare(a.filingDate) ||
    b.accessionNumber.localeCompare(a.accessionNumber)
  );
}

function toFilings(cik: string, submissions: EdgarSubmissions): Filing[] {
  const recent = submissions.filings.recent;
  const archiveCik = String(Number(cik)); // archive paths drop the leading zeros
  return recent.accessionNumber.map((accessionNumber, i) => {
    const primaryDocument = recent.primaryDocument[i];
    return filingSchema.parse({
      form: recent.form[i],
      filingDate: recent.filingDate[i],
      reportDate: recent.reportDate[i] || null,
      accessionNumber,
      documentUrl: primaryDocument
        ? `${ARCHIVES_URL}/${archiveCik}/${accessionNumber.replaceAll('-', '')}/${primaryDocument}`
        : null,
    });
  });
}
