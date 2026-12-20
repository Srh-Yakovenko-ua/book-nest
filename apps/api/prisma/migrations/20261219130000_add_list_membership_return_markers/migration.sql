-- CreateTable
CREATE TABLE "list_membership_return_markers" (
    "id" UUID NOT NULL,
    "list_id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "list_membership_return_markers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "list_membership_return_markers_list_id_book_id_key" ON "list_membership_return_markers"("list_id", "book_id");

-- CreateIndex
CREATE INDEX "list_membership_return_markers_expires_at_idx" ON "list_membership_return_markers"("expires_at");

-- AddForeignKey
ALTER TABLE "list_membership_return_markers" ADD CONSTRAINT "list_membership_return_markers_list_id_fkey" FOREIGN KEY ("list_id") REFERENCES "book_lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "list_membership_return_markers" ADD CONSTRAINT "list_membership_return_markers_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;
