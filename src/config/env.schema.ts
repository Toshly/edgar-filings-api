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
});

export type Env = z.infer<typeof envSchema>;
