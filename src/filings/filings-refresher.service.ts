import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { COMPANY_REGISTRY } from '../companies/company.registry';
import { EdgarClient } from './edgar.client';
import { FilingsStore } from './filings.store';

const REFRESH_INTERVAL_MS = 10 * 60 * 1000;

@Injectable()
export class FilingsRefresher implements OnApplicationBootstrap {
  private readonly logger = new Logger(FilingsRefresher.name);
  private refreshing = false;

  constructor(
    private readonly edgar: EdgarClient,
    private readonly store: FilingsStore,
  ) {}

  // Awaited before the app starts listening, so the store is filled before the first request.
  async onApplicationBootstrap(): Promise<void> {
    await this.refreshAll();
  }

  @Interval(REFRESH_INTERVAL_MS)
  async refreshAll(): Promise<void> {
    if (this.refreshing) {
      this.logger.warn('Previous refresh still running; skipping this one');
      return;
    }
    this.refreshing = true;
    try {
      // One request at a time: well under SEC's limit of 10 requests a second.
      for (const { cik } of COMPANY_REGISTRY) {
        await this.refreshCompany(cik);
      }
    } finally {
      this.refreshing = false;
    }
  }

  private async refreshCompany(cik: string): Promise<void> {
    try {
      const filings = await this.edgar.fetchRecentFilings(cik);
      this.store.set({ cik, fetchedAt: new Date().toISOString(), filings });
      this.logger.log(`Stored ${filings.length} filings for CIK ${cik}`);
    } catch (error) {
      // Keep serving the last good data; the next refresh tries again.
      this.logger.error(
        `Refreshing filings for CIK ${cik} failed; keeping the previous data`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
