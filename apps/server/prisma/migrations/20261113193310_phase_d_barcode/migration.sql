-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_products" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "printName" TEXT,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "categoryId" INTEGER,
    "unit" TEXT NOT NULL DEFAULT 'pcs',
    "price" REAL NOT NULL,
    "stockQty" REAL NOT NULL DEFAULT 0,
    "lowStockAt" REAL NOT NULL DEFAULT 10,
    "isRawMilk" BOOLEAN NOT NULL DEFAULT false,
    "quickQtys" TEXT,
    "barcode" TEXT,
    "mrp" REAL,
    "hsnCode" TEXT,
    "taxSlab" TEXT,
    "isBarcoded" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "products_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_products" ("category", "categoryId", "createdAt", "id", "isActive", "isRawMilk", "lowStockAt", "name", "price", "printName", "quickQtys", "stockQty", "unit", "updatedAt") SELECT "category", "categoryId", "createdAt", "id", "isActive", "isRawMilk", "lowStockAt", "name", "price", "printName", "quickQtys", "stockQty", "unit", "updatedAt" FROM "products";
DROP TABLE "products";
ALTER TABLE "new_products" RENAME TO "products";
CREATE UNIQUE INDEX "products_barcode_key" ON "products"("barcode");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
