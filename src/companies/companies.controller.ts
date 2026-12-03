import { Controller, Get, Param } from '@nestjs/common';
import { tickerParamSchema, type Company } from './companies.schemas';
import { CompaniesService } from './companies.service';

@Controller({ path: 'companies', version: '1' })
export class CompaniesController {
  constructor(private readonly companies: CompaniesService) {}

  @Get(':ticker')
  findByTicker(
    @Param('ticker', { schema: tickerParamSchema }) ticker: string,
  ): Company {
    return this.companies.findByTicker(ticker);
  }
}
