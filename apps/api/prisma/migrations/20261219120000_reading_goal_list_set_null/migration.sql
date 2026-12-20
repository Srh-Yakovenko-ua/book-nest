-- AlterTable
ALTER TABLE "reading_goals" ADD COLUMN "source_list_purged_at" TIMESTAMPTZ;

-- DropForeignKey
ALTER TABLE "reading_goals" DROP CONSTRAINT "reading_goals_list_id_fkey";

-- AddForeignKey
ALTER TABLE "reading_goals" ADD CONSTRAINT "reading_goals_list_id_fkey" FOREIGN KEY ("list_id") REFERENCES "book_lists"("id") ON DELETE SET NULL ON UPDATE CASCADE;
