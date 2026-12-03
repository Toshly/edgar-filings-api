import {
  type INestApplication,
  StandardSchemaValidationPipe,
  VersioningType,
} from '@nestjs/common';

// Shared by main.ts and the e2e tests, so tests run the app as it is deployed.
export function configureApp(app: INestApplication): INestApplication {
  app.enableVersioning({ type: VersioningType.URI });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  return app;
}
