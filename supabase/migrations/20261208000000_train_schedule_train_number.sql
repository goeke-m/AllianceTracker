ALTER TABLE "public"."train_schedule"
  ADD COLUMN "train" smallint NOT NULL DEFAULT 1;

ALTER TABLE "public"."train_schedule"
  ADD CONSTRAINT "train_schedule_train_check" CHECK ("train" IN (1, 2));
