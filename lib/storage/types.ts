import { z } from "zod";

export const storedConfigSchema = z.object({
  version: z.literal(1),
  updatedAt: z.string(),
  config: z.unknown(),
});

/** What we persist. `config` is normalized on read so old saves keep working. */
export type StoredConfig = z.infer<typeof storedConfigSchema>;
