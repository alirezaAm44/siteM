ALTER TABLE "donations" ADD COLUMN "settlement_status" text DEFAULT 'unsettled' NOT NULL;--> statement-breakpoint
ALTER TABLE "donations" ADD COLUMN "settled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN "approval_note" text;--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_settlement_status_check" CHECK ("donations"."settlement_status" IN ('unsettled','settled'));