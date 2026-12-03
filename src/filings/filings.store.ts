import { Injectable } from '@nestjs/common';
import {
  companyFilingsSchema,
  type CompanyFilings,
  type Filing,
} from './filings.schemas';

/** In-memory filings per company, keyed by 10-digit CIK. Each app instance keeps its own. */
@Injectable()
export class FilingsStore {
  private readonly byCik = new Map<string, CompanyFilings>();
  // accession number -> CIK -> filing. A filing can be listed under several companies.
  private readonly byAccessionNumber = new Map<string, Map<string, Filing>>();

  get(cik: string): CompanyFilings | undefined {
    return this.byCik.get(cik);
  }

  /** Every company the filing is listed under, with that company's copy of it. */
  findByAccessionNumber(
    accessionNumber: string,
  ): { cik: string; filing: Filing }[] {
    const listings = this.byAccessionNumber.get(accessionNumber);
    return listings
      ? [...listings].map(([cik, filing]) => ({ cik, filing }))
      : [];
  }

  /** Replaces a company's filings. Throws, keeping the old entry, if the new one is invalid. */
  set(entry: CompanyFilings): void {
    const next = companyFilingsSchema.parse(entry);

    for (const filing of this.byCik.get(next.cik)?.filings ?? []) {
      const listings = this.byAccessionNumber.get(filing.accessionNumber);
      listings?.delete(next.cik);
      if (listings?.size === 0) {
        this.byAccessionNumber.delete(filing.accessionNumber);
      }
    }
    for (const filing of next.filings) {
      const listings =
        this.byAccessionNumber.get(filing.accessionNumber) ?? new Map();
      listings.set(next.cik, filing);
      this.byAccessionNumber.set(filing.accessionNumber, listings);
    }
    this.byCik.set(next.cik, next);
  }
}
