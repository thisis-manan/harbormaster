import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);

  const port = app.get(ConfigService).getOrThrow<number>('port');
  await app.listen(port, '0.0.0.0');
  Logger.log(`Harbormaster listening on ${port}`, 'Bootstrap');
}

void bootstrap();
