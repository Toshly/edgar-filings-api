import { Controller, Get, Param, Query } from '@nestjs/common';
import { tickerParamSchema } from '../companies/companies.schemas';
import {
  filingsQuerySchema,
  type CompanyFilingsResponse,
  type FilingsQuery,
} from './filings.schemas';
import { FilingsService } from './filings.service';

@Controller({ path: 'companies', version: '1' })
export class FilingsController {
  constructor(private readonly filings: FilingsService) {}

  @Get(':ticker/filings')
  findByTicker(
    @Param('ticker', { schema: tickerParamSchema }) ticker: string,
    @Query({ schema: filingsQuerySchema }) query: FilingsQuery,
  ): CompanyFilingsResponse {
    return this.filings.findByTicker(ticker, query);
  }
}
