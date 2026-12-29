ALTER TABLE "album_photos" ADD COLUMN "blurred_file_id" text NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "photo_consent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "scans" ADD COLUMN "present" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "trip_updates" ADD COLUMN "is_public" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "album_photos" ADD CONSTRAINT "album_photos_blurred_file_id_files_id_fk" FOREIGN KEY ("blurred_file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;