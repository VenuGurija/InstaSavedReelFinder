import { lt, sql } from "drizzle-orm";
import type { Db } from "../db";
import { rateLimits } from "../db/schema";

/** Records one use of `key`. Returns false once it was used more than `limit` times within `minutes`. */
export async function allow(db: Db, key: string, limit: number, minutes: number): Promise<boolean> {
  const expired = sql`${rateLimits.resetAt} <= now()`;
  const reset = sql`now() + make_interval(mins => ${minutes})`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, hits: 1, resetAt: reset })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        hits: sql`case when ${expired} then 1 else ${rateLimits.hits} + 1 end`,
        resetAt: sql`case when ${expired} then ${reset} else ${rateLimits.resetAt} end`,
      },
    })
    .returning({ hits: rateLimits.hits });
  if (row!.hits === 1) await db.delete(rateLimits).where(lt(rateLimits.resetAt, sql`now() - interval '1 day'`));
  return row!.hits <= limit;
}
