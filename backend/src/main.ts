import * as path from 'node:path';

import cookieParser from 'cookie-parser';
import * as fs from 'fs';

import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';

async function bootstrap() {
  const keyPath = path.resolve(process.cwd(), 'certs/localhost-key.pem');
  const certPath = path.resolve(process.cwd(), 'certs/localhost.pem');

  const useHttps =
    process.env.NODE_ENV !== 'production' &&
    fs.existsSync(keyPath) &&
    fs.existsSync(certPath);

  const app = useHttps
    ? await NestFactory.create(AppModule, {
        httpsOptions: {
          key: fs.readFileSync(keyPath),
          cert: fs.readFileSync(certPath),
        },
      })
    : await NestFactory.create(AppModule);

  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true,  forbidNonWhitelisted: true, transform: true }));

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
