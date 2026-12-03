import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { CompaniesService } from '../companies/companies.service';
import {
  companyFilingsResponseSchema,
  type CompanyFilingsResponse,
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
    return companyFilingsResponseSchema.parse({
      cik: company.cik,
      name: company.name,
      tickers: company.tickers,
      fetchedAt: stored.fetchedAt,
      filings: filterFilings(stored.filings, query),
    });
  }
}

// Keeps the stored order (newest first). Every filter that is sent must match.
// Form types match exactly: 10-K does not include 10-K/A.
// Dates are inclusive and compared as YYYY-MM-DD strings.
function filterFilings(
  filings: Filing[],
  { form, fromDate, toDate }: FilingsQuery,
): Filing[] {
  const forms = form ? new Set(form) : undefined;
  return filings.filter(
    (filing) =>
      (!forms || forms.has(filing.form)) &&
      (!fromDate || filing.filingDate >= fromDate) &&
      (!toDate || filing.filingDate <= toDate),
  );
}
