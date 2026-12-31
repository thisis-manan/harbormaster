import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';

/** Settings shared by the real server and the tests. */
export function configureApp(app: NestExpressApplication): void {
  app.useBodyParser('json', { limit: '2mb' }); // long prompts exceed the 100kb default
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.enableShutdownHooks();
}
