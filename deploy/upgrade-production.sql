-- GBB Fashion — production database upgrade
-- Generated from: committed schema (HEAD) -> current prisma/schema.prisma
--
-- Run ONCE against the production database before (or right after) deploying
-- this build. Every change is additive: new columns are nullable or defaulted
-- and the new table is empty, so existing orders and products are untouched.
--
-- Preferred method on the server:  DATABASE_URL="mysql://..." npx prisma db push
-- Use this file only if you cannot run the Prisma CLI (e.g. phpMyAdmin > SQL).
-- AlterTable
ALTER TABLE `Order` ADD COLUMN `discount` DOUBLE NOT NULL DEFAULT 0,
    ADD COLUMN `smsFailReason` VARCHAR(191) NULL,
    ADD COLUMN `smsOtpAttempts` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `smsOtpExpiresAt` DATETIME(3) NULL,
    ADD COLUMN `smsOtpHash` VARCHAR(191) NULL,
    ADD COLUMN `smsOtpLastSentAt` DATETIME(3) NULL,
    ADD COLUMN `smsOtpSendCount` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `smsVerificationRequired` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `smsVerified` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `smsVerifiedAt` DATETIME(3) NULL,
    ADD COLUMN `smsVerifiedPhone` VARCHAR(191) NULL;
-- AlterTable
ALTER TABLE `OrderItem` ADD COLUMN `discount` DOUBLE NOT NULL DEFAULT 0;
-- AlterTable
ALTER TABLE `OrderReturn` ADD COLUMN `previousTotalAmount` DOUBLE NULL;
-- AlterTable
ALTER TABLE `OrderReturnItem` ADD COLUMN `exchangeOrderItemId` VARCHAR(191) NULL,
    ADD COLUMN `exchangeProductId` VARCHAR(191) NULL,
    ADD COLUMN `exchangeSplit` BOOLEAN NOT NULL DEFAULT false;
-- CreateTable
CREATE TABLE `ProductSlugHistory` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `productId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `ProductSlugHistory_slug_key`(`slug`),
    INDEX `ProductSlugHistory_productId_idx`(`productId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- CreateIndex
CREATE INDEX `Order_smsVerified_idx` ON `Order`(`smsVerified`);
-- AddForeignKey
ALTER TABLE `ProductSlugHistory` ADD CONSTRAINT `ProductSlugHistory_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `Product`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
node.exe : ┌─────────────────────────────────────────────────────────┐
At line:1 char:1
+ & "C:\Program Files\nodejs/node.exe" "C:\Program Files\nodejs/node_mo ...
+ ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
    + CategoryInfo          : NotSpecified: (┌──────────────...──────────────┐:String) [], RemoteException
    + FullyQualifiedErrorId : NativeCommandError
 
│  Update available 6.19.3 -> 8.0.0-rc.42                 │
│                                                         │
│  This is a major update - please follow the guide at    │
│  https://pris.ly/d/major-version-upgrade                │
│                                                         │
│  Run the following to update                            │
│    npm i --save-dev prisma@latest                       │
│    npm i @prisma/client@latest                          │
└─────────────────────────────────────────────────────────┘
