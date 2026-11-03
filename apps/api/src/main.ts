import { env, corsOrigins } from "./config/env";
import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { AppModule } from "./app.module";

const DEVICE_HEADERS = [
  "Content-Type",
  "Authorization",
  "X-License-Code",
  "X-Device-Fingerprint",
  "X-App-Version",
];

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Allowlist origin; request tanpa Origin (curl, device lokal/server-to-server) tetap dilayani.
  const allowed = new Set(corsOrigins);
  app.enableCors({
    origin: (origin, callback) => callback(null, !origin || allowed.has(origin)),
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: DEVICE_HEADERS,
    maxAge: 600,
  });

  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
  );
  await app.listen(env.API_PORT);
  console.log(`API listening on ${env.API_PORT} (CORS: ${corsOrigins.join(", ") || "-"})`);
}
bootstrap();
