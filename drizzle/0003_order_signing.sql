ALTER TABLE "bookings" DROP CONSTRAINT "bookings_sign_token_unique";--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "payoff_discount" jsonb;--> statement-breakpoint
CREATE INDEX "bookings_sign_token" ON "bookings" USING btree ("sign_token");