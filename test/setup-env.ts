// Runs before each e2e test file, ahead of AppModule's env validation.
process.env.SEC_USER_AGENT ??= 'edgar-filings-api tests tests@example.com';
