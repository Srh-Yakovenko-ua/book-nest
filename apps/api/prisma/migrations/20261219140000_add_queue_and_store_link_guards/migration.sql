-- AlterTable
ALTER TABLE "books" ADD COLUMN     "queue_generation" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "store_links_generation" INTEGER NOT NULL DEFAULT 0;
