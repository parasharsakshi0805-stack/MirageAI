import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const envSchema = z.object({
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_SIM_MODEL: z.string().optional().default(''),
  GROQ_CLASSIFY_MODEL: z.string().optional().default(''),
  DASHBOARD_TOKEN: z.string().min(1, 'DASHBOARD_TOKEN is required'),
  SSH_PORT: z.coerce
    .number()
    .int()
    .min(1)
    .max(65535)
    .default(2222)
    .refine((port) => port !== 22, {
      message: 'SSH_PORT must never be 22',
    }),
  HTTP_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CLIENT_ORIGIN: z.string().min(1).default('http://localhost:5173'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const config = parsed.data;
