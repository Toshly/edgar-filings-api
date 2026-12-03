import { Injectable, NotFoundException } from '@nestjs/common';
import { companySchema, type Company } from './companies.schemas';
import { COMPANY_REGISTRY } from './company.registry';

@Injectable()
export class CompaniesService {
  private readonly byTicker = new Map<string, Company>(
    COMPANY_REGISTRY.flatMap((company) =>
      company.tickers.map((ticker) => [ticker, company] as const),
    ),
  );

  /** Expects a ticker that is already uppercase. */
  findByTicker(ticker: string): Company {
    const company = this.byTicker.get(ticker);
    if (!company) {
      throw new NotFoundException(`No company found for ticker ${ticker}`);
    }
    // Validates what is delivered and returns a copy, so callers can't change the registry.
    return companySchema.parse(company);
  }
}
