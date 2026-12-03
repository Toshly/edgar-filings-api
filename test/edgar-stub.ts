// Stubs EDGAR at the network edge for e2e tests, so the real client still maps
// and sorts the data and no request reaches SEC.

/** One filing as EDGAR's submissions endpoint describes it. */
export interface RawFiling {
  accessionNumber: string;
  form: string;
  filingDate: string;
  reportDate: string;
  primaryDocument: string;
}

function submissionsJson(cik: string, filings: RawFiling[]) {
  return {
    cik: String(Number(cik)),
    name: 'fixture',
    filings: {
      recent: {
        accessionNumber: filings.map((f) => f.accessionNumber),
        form: filings.map((f) => f.form),
        filingDate: filings.map((f) => f.filingDate),
        reportDate: filings.map((f) => f.reportDate),
        primaryDocument: filings.map((f) => f.primaryDocument),
      },
    },
  };
}

/**
 * Answers every EDGAR submissions request with the filings `filingsFor` gives
 * for that CIK. Read on each request, so tests can change the data and refresh.
 * Undo with jest.restoreAllMocks().
 */
export function stubEdgarFetch(filingsFor: (cik: string) => RawFiling[]) {
  return jest.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    const cik = /CIK(\d{10})\.json$/.exec(url)![1];
    return Promise.resolve(
      Response.json(submissionsJson(cik, filingsFor(cik))),
    );
  });
}
