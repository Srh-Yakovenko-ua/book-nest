-- CreateTable
CREATE TABLE "note_characters" (
    "note_id" UUID NOT NULL,
    "book_character_id" UUID NOT NULL,

    CONSTRAINT "note_characters_pkey" PRIMARY KEY ("note_id","book_character_id")
);

-- CreateIndex
CREATE INDEX "note_characters_book_character_id_idx" ON "note_characters"("book_character_id");

-- AddForeignKey
ALTER TABLE "note_characters" ADD CONSTRAINT "note_characters_note_id_fkey" FOREIGN KEY ("note_id") REFERENCES "notes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "note_characters" ADD CONSTRAINT "note_characters_book_character_id_fkey" FOREIGN KEY ("book_character_id") REFERENCES "book_characters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
