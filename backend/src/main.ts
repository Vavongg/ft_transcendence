import * as path from 'node:path';

import cookieParser from 'cookie-parser';
import * as fs from 'fs';

import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';

async function bootstrap() {
  const httpsOptions = {
    key: fs.readFileSync(path.resolve(process.cwd(), 'certs/localhost-key.pem')),
    cert: fs.readFileSync(path.resolve(process.cwd(), 'certs/localhost.pem')),
  }

  const app = await NestFactory.create(AppModule, {
    httpsOptions,
  });
  app.use(cookieParser())
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true,  }));
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
