import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CompaniesService } from '../companies/companies.service';
import { encodeCursor, isAfterCursor } from './filings.cursor';
import {
  companyFilingsResponseSchema,
  filingLookupResponseSchema,
  FILINGS_PAGE_SIZE,
  type CompanyFilingsResponse,
  type FilingLookupResponse,
  type Filing,
  type FilingsQuery,
} from './filings.schemas';
import { FilingsStore } from './filings.store';

@Injectable()
export class FilingsService {
  constructor(
    private readonly companies: CompaniesService,
    private readonly store: FilingsStore,
  ) {}

  /**
   * Expects an uppercase ticker and a validated query.
   * 404 if the ticker isn't in the registry, 503 if no filings are stored yet.
   */
  findByTicker(ticker: string, query: FilingsQuery): CompanyFilingsResponse {
    const company = this.companies.findByTicker(ticker);
    const stored = this.store.get(company.cik);
    if (!stored) {
      throw new ServiceUnavailableException(
        `Filings for ticker ${ticker} are not available yet`,
      );
    }
    const matches = filterFilings(stored.filings, query);
    const page = matches.slice(0, FILINGS_PAGE_SIZE);
    const last = page.at(-1);
    return companyFilingsResponseSchema.parse({
      cik: company.cik,
      name: company.name,
      tickers: company.tickers,
      fetchedAt: stored.fetchedAt,
      filings: page,
      nextCursor:
        last && matches.length > page.length ? encodeCursor(last) : null,
    });
  }

  /** Expects a validated accession number. 404 if no stored company lists it. */
  findByAccessionNumber(accessionNumber: string): FilingLookupResponse {
    const listings = this.store
      .findByAccessionNumber(accessionNumber)
      .sort((a, b) => a.cik.localeCompare(b.cik));
    if (listings.length === 0) {
      throw new NotFoundException(
        `No filing found with accession number ${accessionNumber}`,
      );
    }
    return filingLookupResponseSchema.parse({
      companies: listings.map(({ cik }) => this.companies.findByCik(cik)),
      // Every listing describes the same filing; SEC serves the document
      // under any of the companies' CIKs, so the first one's URL works.
      filing: listings[0].filing,
    });
  }
}

// Keeps the stored order (newest first). Every filter that is sent must match.
// Form types match exactly: 10-K does not include 10-K/A.
// Dates are inclusive and compared as YYYY-MM-DD strings.
// The cursor keeps only filings after the previous page's last one, by the sort key.
function filterFilings(
  filings: Filing[],
  { form, fromDate, toDate, cursor }: FilingsQuery,
): Filing[] {
  const forms = form ? new Set(form) : undefined;
  return filings.filter(
    (filing) =>
      (!forms || forms.has(filing.form)) &&
      (!fromDate || filing.filingDate >= fromDate) &&
      (!toDate || filing.filingDate <= toDate) &&
      (!cursor || isAfterCursor(filing, cursor)),
  );
}
