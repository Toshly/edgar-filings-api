import { Controller, Get, Param } from '@nestjs/common';
import { tickerParamSchema } from '../companies/companies.schemas';
import type { CompanyFilingsResponse } from './filings.schemas';
import { FilingsService } from './filings.service';

@Controller({ path: 'companies', version: '1' })
export class FilingsController {
  constructor(private readonly filings: FilingsService) {}

  @Get(':ticker/filings')
  findByTicker(
    @Param('ticker', { schema: tickerParamSchema }) ticker: string,
  ): CompanyFilingsResponse {
    return this.filings.findByTicker(ticker);
  }
}
