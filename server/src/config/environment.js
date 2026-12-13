const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config();

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().trim().min(1).default('mongodb://127.0.0.1:27017/invtrack'),
  CLIENT_ORIGIN: z.string().url(),
  JWT_SECRET: z.string().min(32).refine((secret) => !secret.includes('replace-with'), {
    message: 'must be a configured random secret of at least 32 characters',
  }),
  JWT_EXPIRES_IN: z.string().regex(/^\d+[smhd]$/).default('30m'),
});

const result = environmentSchema.safeParse(process.env);

if (!result.success) {
  const details = result.error.issues
    .map(({ path, message }) => `${path.join('.')}: ${message}`)
    .join('; ');
  throw new Error(`Invalid environment configuration: ${details}`);
}

module.exports = result.data;
