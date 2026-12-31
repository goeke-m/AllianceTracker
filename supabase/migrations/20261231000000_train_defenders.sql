-- Fixed defender (First Mate / VIP) slot per VS day and train. Every Friday a
-- pg_cron job copies these into next week's train_schedule, filling only slots
-- whose VIP is still empty so manual swaps survive.

CREATE TABLE IF NOT EXISTS "public"."train_defenders" (
    "day_index" smallint NOT NULL,
    "train" smallint NOT NULL,
    "member_id" "uuid" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "train_defenders_pkey" PRIMARY KEY ("day_index", "train"),
    CONSTRAINT "train_defenders_day_index_check" CHECK ("day_index" >= 0 AND "day_index" <= 6),
    CONSTRAINT "train_defenders_train_check" CHECK ("train" IN (1, 2)),
    CONSTRAINT "train_defenders_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE CASCADE
);

ALTER TABLE "public"."train_defenders" OWNER TO "postgres";

ALTER TABLE "public"."train_defenders" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "train_defenders_select" ON "public"."train_defenders" FOR SELECT TO "authenticated" USING (true);

CREATE POLICY "train_defenders_insert" ON "public"."train_defenders" FOR INSERT TO "authenticated" WITH CHECK ((((("auth"."jwt"() -> 'user_metadata'::"text") ->> 'is_admin'::"text"))::boolean = true));

CREATE POLICY "train_defenders_update" ON "public"."train_defenders" FOR UPDATE TO "authenticated" USING ((((("auth"."jwt"() -> 'user_metadata'::"text") ->> 'is_admin'::"text"))::boolean = true)) WITH CHECK ((((("auth"."jwt"() -> 'user_metadata'::"text") ->> 'is_admin'::"text"))::boolean = true));

CREATE POLICY "train_defenders_delete" ON "public"."train_defenders" FOR DELETE TO "authenticated" USING ((((("auth"."jwt"() -> 'user_metadata'::"text") ->> 'is_admin'::"text"))::boolean = true));

GRANT ALL ON TABLE "public"."train_defenders" TO "anon";
GRANT ALL ON TABLE "public"."train_defenders" TO "authenticated";
GRANT ALL ON TABLE "public"."train_defenders" TO "service_role";

-- Fill the VIP of each train_schedule slot in the week starting p_week_start
-- (a Sunday) from train_defenders. NULL means next week: the Sunday after the
-- active VS date, which rolls over at 22:00 US Eastern (see src/lib/vsDate.ts).
-- Slots that already have a VIP are left alone. Returns the number filled.
CREATE OR REPLACE FUNCTION "public"."populate_week_defenders"("p_week_start" date DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_active date;
  v_week_start date;
  v_updated integer;
  v_inserted integer;
BEGIN
  IF p_week_start IS NULL THEN
    v_active := ((now() AT TIME ZONE 'America/New_York') - interval '22 hours')::date;
    v_week_start := v_active - extract(dow FROM v_active)::int + 7;
  ELSE
    v_week_start := p_week_start;
  END IF;

  -- Existing rows with no VIP. Dates are stored as UTC midnight timestamps.
  UPDATE train_schedule ts
     SET "VIP" = d.member_id,
         updated_at = now()
    FROM train_defenders d
   WHERE ts."VIP" IS NULL
     AND ts.train = d.train
     AND (ts."Date" AT TIME ZONE 'UTC')::date = v_week_start + d.day_index;
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  -- Slots with no row at all.
  INSERT INTO train_schedule ("Date", train, "VIP")
  SELECT ((v_week_start + d.day_index)::timestamp AT TIME ZONE 'UTC'), d.train, d.member_id
    FROM train_defenders d
   WHERE NOT EXISTS (
     SELECT 1 FROM train_schedule ts
      WHERE ts.train = d.train
        AND (ts."Date" AT TIME ZONE 'UTC')::date = v_week_start + d.day_index
   );
  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  RETURN v_updated + v_inserted;
END;
$$;

ALTER FUNCTION "public"."populate_week_defenders"(date) OWNER TO "postgres";

REVOKE ALL ON FUNCTION "public"."populate_week_defenders"(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION "public"."populate_week_defenders"(date) TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."populate_week_defenders"(date) TO "service_role";

-- Fridays 14:00 UTC (~9-10am ET), well clear of the 22:00 ET VS rollover.
-- cron.schedule upserts by job name, so re-running is safe.
CREATE EXTENSION IF NOT EXISTS "pg_cron";

SELECT cron.schedule(
  'populate-week-defenders',
  '0 14 * * 5',
  $cron$SELECT public.populate_week_defenders()$cron$
);
