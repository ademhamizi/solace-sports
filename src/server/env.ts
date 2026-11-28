import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1).default("pglite://.data/solace"),
  APP_URL: z.url().default("http://localhost:3000"),
  SMTP_URL: z.string().optional(),
  MAIL_FROM: z.string().default("SOLACE SPORTS <no-reply@solace.test>"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
});

export const env = schema.parse(process.env);
