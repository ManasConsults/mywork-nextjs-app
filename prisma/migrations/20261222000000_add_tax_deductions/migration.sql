-- CreateEnum
CREATE TYPE "CoveredByRate" AS ENUM ('WFH_FIXED_RATE', 'CAR_CENTS_PER_KM');

-- AlterTable
ALTER TABLE "categories" ADD COLUMN     "businessUsePct" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "coveredBy" "CoveredByRate";

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "gstAmount" INTEGER;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "gstRegistered" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "tax_year_settings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "taxRegion" TEXT NOT NULL,
    "taxYear" INTEGER NOT NULL,
    "wfhHoursEmployed" DOUBLE PRECISION,
    "wfhHoursBusiness" DOUBLE PRECISION,
    "carKmEmployed" INTEGER,
    "carKmBusiness" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tax_year_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assets" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "cost" INTEGER NOT NULL,
    "purchaseDate" TIMESTAMP(3) NOT NULL,
    "effectiveLifeYears" DOUBLE PRECISION NOT NULL,
    "workUsePct" INTEGER NOT NULL DEFAULT 100,
    "workContext" "WorkContext" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tax_year_settings_userId_taxRegion_taxYear_key" ON "tax_year_settings"("userId", "taxRegion", "taxYear");

-- CreateIndex
CREATE INDEX "assets_userId_purchaseDate_idx" ON "assets"("userId", "purchaseDate");

-- AddForeignKey
ALTER TABLE "tax_year_settings" ADD CONSTRAINT "tax_year_settings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

