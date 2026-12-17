import 'reflect-metadata';
import 'class-validator';
import 'class-transformer';
import express from 'express';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ExpressAdapter, NestExpressApplication } from '@nestjs/platform-express';
import * as path from 'path';
import * as fs from 'fs';
import { AppModule } from './app.module';

let cachedServer: any = null;
let initPromise: Promise<any> | null = null;

async function createConfiguredApp() {
  const server = express();
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule,
    new ExpressAdapter(server),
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

  if (!process.env.VERCEL) {
    const uploadsDir = path.join(process.cwd(), 'uploads');
    fs.mkdirSync(uploadsDir, { recursive: true });
    app.useStaticAssets(uploadsDir, { prefix: '/uploads/' });
  }

  return { app, server };
}

async function getServerlessHandler() {
  if (cachedServer) return cachedServer;
  if (!initPromise) {
    initPromise = (async () => {
      const { app, server } = await createConfiguredApp();
      await app.init();
      cachedServer = server;
      return cachedServer;
    })();
  }
  return initPromise;
}

async function bootstrap() {
  const { app } = await createConfiguredApp();
  const port = process.env.PORT || 4000;
  await app.listen(port);
  console.log(`Glorry Bibbles Backend API listening on http://localhost:${port}/api`);
}

if (!process.env.VERCEL) {
  bootstrap();
}

export default async function handler(req: any, res: any) {
  const server = await getServerlessHandler();
  return server(req, res);
}
