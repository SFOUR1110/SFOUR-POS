-- CreateTable
CREATE TABLE "print_profiles" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "paperWidthMm" INTEGER NOT NULL DEFAULT 80,
    "charsPerLine" INTEGER NOT NULL DEFAULT 48,
    "autoCut" BOOLEAN NOT NULL DEFAULT true,
    "openDrawer" BOOLEAN NOT NULL DEFAULT false,
    "fontScale" INTEGER NOT NULL DEFAULT 1,
    "showLogo" BOOLEAN NOT NULL DEFAULT false,
    "showGstin" BOOLEAN NOT NULL DEFAULT true,
    "showTokenSlip" BOOLEAN NOT NULL DEFAULT true,
    "headerText" TEXT,
    "footerText" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" DATETIME NOT NULL
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_bills" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "billNo" TEXT NOT NULL,
    "tokenNo" INTEGER,
    "counterId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "shiftId" INTEGER,
    "customerId" INTEGER,
    "subtotal" REAL NOT NULL,
    "discount" REAL NOT NULL DEFAULT 0,
    "total" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "note" TEXT,
    "printCount" INTEGER NOT NULL DEFAULT 0,
    "printedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "bills_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "counters" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "bills_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "bills_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "shifts" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "bills_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_bills" ("billNo", "counterId", "createdAt", "customerId", "discount", "id", "printedAt", "shiftId", "status", "subtotal", "total", "userId") SELECT "billNo", "counterId", "createdAt", "customerId", "discount", "id", "printedAt", "shiftId", "status", "subtotal", "total", "userId" FROM "bills";
DROP TABLE "bills";
ALTER TABLE "new_bills" RENAME TO "bills";
CREATE UNIQUE INDEX "bills_billNo_key" ON "bills"("billNo");
CREATE TABLE "new_counters" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "pcIdentifier" TEXT NOT NULL,
    "billPrefix" TEXT NOT NULL DEFAULT 'C',
    "lastBillSeq" INTEGER NOT NULL DEFAULT 0,
    "lastTokenSeq" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true
);
INSERT INTO "new_counters" ("id", "isActive", "name", "pcIdentifier") SELECT "id", "isActive", "name", "pcIdentifier" FROM "counters";
DROP TABLE "counters";
ALTER TABLE "new_counters" RENAME TO "counters";
CREATE UNIQUE INDEX "counters_pcIdentifier_key" ON "counters"("pcIdentifier");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "print_profiles_name_key" ON "print_profiles"("name");
