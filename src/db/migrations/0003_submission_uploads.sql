CREATE TABLE "file_scan_outbox" (
	"file_id" uuid PRIMARY KEY NOT NULL,
	"correlation_id" varchar NOT NULL,
	"traceparent" varchar,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "submission_uploads" (
	"object_key" varchar PRIMARY KEY NOT NULL,
	"team_id" uuid NOT NULL,
	"leader_user_id" uuid NOT NULL,
	"problem_statement_id" uuid NOT NULL,
	"original_filename" varchar NOT NULL,
	"mime_type" varchar NOT NULL,
	"size_bytes" bigint NOT NULL,
	"checksum_sha256" varchar NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	CONSTRAINT "submission_uploads_size_bytes_check" CHECK ("submission_uploads"."size_bytes" between 1 and 10485760)
);
--> statement-breakpoint
ALTER TABLE "submission_files" ADD COLUMN "object_etag" varchar;--> statement-breakpoint
ALTER TABLE "file_scan_outbox" ADD CONSTRAINT "file_scan_outbox_file_id_submission_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."submission_files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_uploads" ADD CONSTRAINT "submission_uploads_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_uploads" ADD CONSTRAINT "submission_uploads_leader_user_id_users_id_fk" FOREIGN KEY ("leader_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_uploads" ADD CONSTRAINT "submission_uploads_problem_statement_id_problem_statements_id_fk" FOREIGN KEY ("problem_statement_id") REFERENCES "public"."problem_statements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "file_scan_outbox_pending_idx" ON "file_scan_outbox" USING btree ("next_attempt_at","file_id") WHERE "file_scan_outbox"."published_at" is null;--> statement-breakpoint
CREATE INDEX "submission_uploads_unclaimed_expiry_idx" ON "submission_uploads" USING btree ("expires_at") WHERE "submission_uploads"."consumed_at" is null;