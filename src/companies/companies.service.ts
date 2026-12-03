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

  private readonly byCik = new Map<string, Company>(
    COMPANY_REGISTRY.map((company) => [company.cik, company] as const),
  );

  /** Expects a 10-digit CIK, leading zeros included. */
  findByCik(cik: string): Company {
    const company = this.byCik.get(cik);
    if (!company) {
      throw new NotFoundException(`No company found for CIK ${cik}`);
    }
    return companySchema.parse(company);
  }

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
