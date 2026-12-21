-- CreateTable
CREATE TABLE "quote_create_receipts" (
    "user_id" UUID NOT NULL,
    "intent_id" UUID NOT NULL,
    "target_digest" TEXT,
    "quote_id" UUID,
    "accepted_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "quote_create_receipts_pkey" PRIMARY KEY ("user_id","intent_id")
);

-- CreateIndex
CREATE INDEX "quote_create_receipts_quote_id_idx" ON "quote_create_receipts"("quote_id");

-- CreateIndex
CREATE INDEX "quote_create_receipts_expires_at_idx" ON "quote_create_receipts"("expires_at");

-- AddForeignKey
ALTER TABLE "quote_create_receipts" ADD CONSTRAINT "quote_create_receipts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_create_receipts" ADD CONSTRAINT "quote_create_receipts_quote_id_fkey" FOREIGN KEY ("quote_id") REFERENCES "quotes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
