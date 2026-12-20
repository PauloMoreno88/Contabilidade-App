-- Extra PDFs published with a guide ("informação adicional"), optional, several per guide.
ALTER TABLE "StoredFile" ADD COLUMN "attachmentOfId" TEXT;

CREATE INDEX "StoredFile_attachmentOfId_idx" ON "StoredFile"("attachmentOfId");

ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_attachmentOfId_fkey" FOREIGN KEY ("attachmentOfId") REFERENCES "TaxGuide"("id") ON DELETE SET NULL ON UPDATE CASCADE;
