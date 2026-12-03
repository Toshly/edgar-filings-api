import { z } from 'zod';

export const envSchema = z.object({
  // SEC asks every client to identify itself: https://www.sec.gov/os/webmaster-faq#developers
  SEC_USER_AGENT: z
    .string()
    .trim()
    .regex(
      /^\S.*\s\S+@\S+\.\S+$/,
      'must be "<name> <email>", for example "Acme Corp admin@acme.com"',
    ),
  PORT: z.coerce
    .number()
    .int()
    .min(1)
    .max(65535, 'must be a port number from 1 to 65535')
    .default(3000),
});

export type Env = z.infer<typeof envSchema>;
