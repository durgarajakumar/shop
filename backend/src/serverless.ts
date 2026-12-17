import 'reflect-metadata';
import 'class-validator';
import 'class-transformer';
import express from 'express';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ExpressAdapter, NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

let cachedExpressApp: any = null;
let initPromise: Promise<any> | null = null;

async function getExpressApp() {
  if (cachedExpressApp) return cachedExpressApp;
  if (!initPromise) {
    initPromise = (async () => {
      const server = express();
      const app = await NestFactory.create<NestExpressApplication>(
        AppModule,
        new ExpressAdapter(server),
        { logger: ['error', 'warn', 'log'] },
      );
      app.setGlobalPrefix('api');
      app.useGlobalPipes(
        new ValidationPipe({
          whitelist: true,
          transform: true,
          forbidNonWhitelisted: false,
        }),
      );
      app.enableCors({
        origin: true,
        credentials: true,
      });
      await app.init();
      cachedExpressApp = server;
      return cachedExpressApp;
    })();
  }
  return initPromise;
}

export default async function handler(req: any, res: any) {
  const app = await getExpressApp();
  return app(req, res);
}
