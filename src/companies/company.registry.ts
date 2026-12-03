import { companyRegistrySchema, type Company } from './companies.schemas';

// CIKs keep their leading zeros and names keep EDGAR's spelling and casing.
const COMPANIES: readonly Company[] = [
  { cik: '0000320193', name: 'Apple Inc.', tickers: ['AAPL'] },
  { cik: '0001326801', name: 'Meta Platforms, Inc.', tickers: ['META'] },
  { cik: '0001652044', name: 'Alphabet Inc.', tickers: ['GOOGL', 'GOOG'] },
  { cik: '0001018724', name: 'AMAZON COM INC', tickers: ['AMZN'] },
  { cik: '0001065280', name: 'NETFLIX INC', tickers: ['NFLX'] },
  { cik: '0000886982', name: 'GOLDMAN SACHS GROUP INC', tickers: ['GS'] },
];

// Validated when the module loads: a bad entry stops the app from starting.
export const COMPANY_REGISTRY: readonly Company[] =
  companyRegistrySchema.parse(COMPANIES);
