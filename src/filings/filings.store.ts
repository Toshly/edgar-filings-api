import { Injectable } from '@nestjs/common';
import { companyFilingsSchema, type CompanyFilings } from './filings.schemas';

/** In-memory filings per company, keyed by 10-digit CIK. Each app instance keeps its own. */
@Injectable()
export class FilingsStore {
  private readonly byCik = new Map<string, CompanyFilings>();

  get(cik: string): CompanyFilings | undefined {
    return this.byCik.get(cik);
  }

  /** Replaces a company's filings. Throws, keeping the old entry, if the new one is invalid. */
  set(entry: CompanyFilings): void {
    this.byCik.set(entry.cik, companyFilingsSchema.parse(entry));
  }
}
