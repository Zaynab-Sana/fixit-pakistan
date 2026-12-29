const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const { z } = require('zod');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  APP_URL: z.string().url().default('http://localhost:5000'),
  CORS_ORIGINS: z.string().default(''),
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//, 'must start with mongodb:// or mongodb+srv://'),
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
  JWT_EXPIRES_HOURS: z.coerce.number().positive().max(72).default(8),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Configuration error in backend/.env:');
  for (const i of parsed.error.issues) console.error(`  ${i.path.join('.')}: ${i.message}`);
  process.exit(1);
}
const env = parsed.data;
env.isProd = env.NODE_ENV === 'production';
env.isTest = env.NODE_ENV === 'test';
env.allowedOrigins = [env.APP_URL, ...env.CORS_ORIGINS.split(',')]
  .map((s) => s.trim())
  .filter(Boolean)
  .map((s) => new URL(s).origin);
module.exports = env;
