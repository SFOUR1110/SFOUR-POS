-- AlterTable
ALTER TABLE "purchases" ADD COLUMN "gstAmount" REAL NOT NULL DEFAULT 0;
ALTER TABLE "purchases" ADD COLUMN "invoiceTotal" REAL NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "purchase_items" ADD COLUMN "sellingPrice" REAL NOT NULL DEFAULT 0;
ALTER TABLE "purchase_items" ADD COLUMN "gstRate" REAL NOT NULL DEFAULT 0;
ALTER TABLE "purchase_items" ADD COLUMN "gstAmount" REAL NOT NULL DEFAULT 0;

-- Existing invoices had no GST split; the amount owed was the goods total.
UPDATE "purchases" SET "invoiceTotal" = "total" WHERE "invoiceTotal" = 0;
