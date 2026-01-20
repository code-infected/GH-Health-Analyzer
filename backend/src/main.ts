import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  
  // Enable CORS for frontend
  app.enableCors({
    origin: ['http://localhost:3000', 'http://127.0.0.1:3000'],
    methods: ['GET', 'POST'],
    credentials: true,
  });

  const port = process.env.PORT || 3001;
  await app.listen(port);
  
  Logger.log(`🚀 GitHub Health Analyzer API running on http://localhost:${port}`, 'Bootstrap');
}
bootstrap();
