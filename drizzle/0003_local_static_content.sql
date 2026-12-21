ALTER TABLE "articles" RENAME COLUMN "section_id" TO "section_key";--> statement-breakpoint
ALTER TABLE "articles" RENAME COLUMN "issue_id" TO "issue_number";--> statement-breakpoint
ALTER TABLE "articles" DROP CONSTRAINT "articles_section_id_sections_id_fk";--> statement-breakpoint
ALTER TABLE "articles" DROP CONSTRAINT "articles_issue_id_issues_id_fk";--> statement-breakpoint
ALTER TABLE "polls" DROP CONSTRAINT "polls_template_id_poll_templates_id_fk";--> statement-breakpoint
ALTER TABLE "articles" ALTER COLUMN "section_key" TYPE varchar(40);--> statement-breakpoint
UPDATE "articles" a SET "section_key" = s."key" FROM "sections" s WHERE s."id"::text = a."section_key";--> statement-breakpoint
UPDATE "articles" a SET "issue_number" = i."number" FROM "issues" i WHERE i."id" = a."issue_number";--> statement-breakpoint
ALTER TABLE "polls" DROP COLUMN "template_id";--> statement-breakpoint
ALTER TABLE "issues" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pages" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "poll_template_options" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "poll_templates" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sections" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "site_settings" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "issues" CASCADE;--> statement-breakpoint
DROP TABLE "pages" CASCADE;--> statement-breakpoint
DROP TABLE "poll_template_options" CASCADE;--> statement-breakpoint
DROP TABLE "poll_templates" CASCADE;--> statement-breakpoint
DROP TABLE "sections" CASCADE;--> statement-breakpoint
DROP TABLE "site_settings" CASCADE;
