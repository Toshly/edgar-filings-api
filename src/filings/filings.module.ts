import { Module } from '@nestjs/common';
import { EdgarClient } from './edgar.client';
import { FilingsRefresher } from './filings-refresher.service';
import { FilingsStore } from './filings.store';

@Module({
  providers: [EdgarClient, FilingsStore, FilingsRefresher],
})
export class FilingsModule {}
