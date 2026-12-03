import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { CompaniesService } from '../companies/companies.service';
import {
  companyFilingsResponseSchema,
  type CompanyFilingsResponse,
} from './filings.schemas';
import { FilingsStore } from './filings.store';

@Injectable()
export class FilingsService {
  constructor(
    private readonly companies: CompaniesService,
    private readonly store: FilingsStore,
  ) {}

  /** Expects an uppercase ticker. 404 if it isn't in the registry, 503 if no filings are stored yet. */
  findByTicker(ticker: string): CompanyFilingsResponse {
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
      filings: stored.filings,
    });
  }
}
