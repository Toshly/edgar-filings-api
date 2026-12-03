import { Module } from '@nestjs/common';
import { CompaniesModule } from '../companies/companies.module';
import { EdgarClient } from './edgar.client';
import { FilingsController } from './filings.controller';
import { FilingsRefresher } from './filings-refresher.service';
import { FilingsService } from './filings.service';
import { FilingsStore } from './filings.store';

@Module({
  imports: [CompaniesModule],
  controllers: [FilingsController],
  providers: [EdgarClient, FilingsStore, FilingsRefresher, FilingsService],
})
export class FilingsModule {}
