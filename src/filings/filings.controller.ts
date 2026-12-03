import { Controller, Get, Param, Query } from '@nestjs/common';
import { tickerParamSchema } from '../companies/companies.schemas';
import {
  accessionNumberParamSchema,
  filingsQuerySchema,
  type CompanyFilingsResponse,
  type FilingLookupResponse,
  type FilingsQuery,
} from './filings.schemas';
import { FilingsService } from './filings.service';

@Controller({ version: '1' })
export class FilingsController {
  constructor(private readonly filings: FilingsService) {}

  @Get('companies/:ticker/filings')
  findByTicker(
    @Param('ticker', { schema: tickerParamSchema }) ticker: string,
    @Query({ schema: filingsQuerySchema }) query: FilingsQuery,
  ): CompanyFilingsResponse {
    return this.filings.findByTicker(ticker, query);
  }

  @Get('filings/:accessionNumber')
  findByAccessionNumber(
    @Param('accessionNumber', { schema: accessionNumberParamSchema })
    accessionNumber: string,
  ): FilingLookupResponse {
    return this.filings.findByAccessionNumber(accessionNumber);
  }
}
