-- GBB Fashion — production database upgrade (safe to re-run)
--
-- Every change is checked against information_schema first, so running this
-- twice, or on a database where some columns already exist, is harmless. It
-- never drops or rewrites data: all columns are nullable or defaulted and the
-- new table starts empty.
--
-- phpMyAdmin: paste the whole file into the SQL tab and Go.
-- Shell:      mysql -u USER -p DBNAME < upgrade-production.sql

DROP PROCEDURE IF EXISTS gbb_upgrade;

DELIMITER $$

CREATE PROCEDURE gbb_upgrade()
BEGIN
    -- helper state
    DECLARE n INT;

    -- ---- Order: discount -------------------------------------------------
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Order' AND COLUMN_NAME = 'discount';
    IF n = 0 THEN
        ALTER TABLE `Order` ADD COLUMN `discount` DOUBLE NOT NULL DEFAULT 0;
    END IF;

    -- ---- Order: SMS / OTP columns ---------------------------------------
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Order' AND COLUMN_NAME = 'smsFailReason';
    IF n = 0 THEN
        ALTER TABLE `Order` ADD COLUMN `smsFailReason` VARCHAR(191) NULL;
    END IF;

    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Order' AND COLUMN_NAME = 'smsOtpAttempts';
    IF n = 0 THEN
        ALTER TABLE `Order` ADD COLUMN `smsOtpAttempts` INTEGER NOT NULL DEFAULT 0;
    END IF;

    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Order' AND COLUMN_NAME = 'smsOtpExpiresAt';
    IF n = 0 THEN
        ALTER TABLE `Order` ADD COLUMN `smsOtpExpiresAt` DATETIME(3) NULL;
    END IF;

    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Order' AND COLUMN_NAME = 'smsOtpHash';
    IF n = 0 THEN
        ALTER TABLE `Order` ADD COLUMN `smsOtpHash` VARCHAR(191) NULL;
    END IF;

    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Order' AND COLUMN_NAME = 'smsOtpLastSentAt';
    IF n = 0 THEN
        ALTER TABLE `Order` ADD COLUMN `smsOtpLastSentAt` DATETIME(3) NULL;
    END IF;

    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Order' AND COLUMN_NAME = 'smsOtpSendCount';
    IF n = 0 THEN
        ALTER TABLE `Order` ADD COLUMN `smsOtpSendCount` INTEGER NOT NULL DEFAULT 0;
    END IF;

    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Order' AND COLUMN_NAME = 'smsVerificationRequired';
    IF n = 0 THEN
        ALTER TABLE `Order` ADD COLUMN `smsVerificationRequired` BOOLEAN NOT NULL DEFAULT false;
    END IF;

    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Order' AND COLUMN_NAME = 'smsVerified';
    IF n = 0 THEN
        ALTER TABLE `Order` ADD COLUMN `smsVerified` BOOLEAN NOT NULL DEFAULT false;
    END IF;

    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Order' AND COLUMN_NAME = 'smsVerifiedAt';
    IF n = 0 THEN
        ALTER TABLE `Order` ADD COLUMN `smsVerifiedAt` DATETIME(3) NULL;
    END IF;

    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Order' AND COLUMN_NAME = 'smsVerifiedPhone';
    IF n = 0 THEN
        ALTER TABLE `Order` ADD COLUMN `smsVerifiedPhone` VARCHAR(191) NULL;
    END IF;

    -- ---- OrderItem: discount --------------------------------------------
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'OrderItem' AND COLUMN_NAME = 'discount';
    IF n = 0 THEN
        ALTER TABLE `OrderItem` ADD COLUMN `discount` DOUBLE NOT NULL DEFAULT 0;
    END IF;

    -- ---- OrderReturn: previousTotalAmount --------------------------------
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'OrderReturn' AND COLUMN_NAME = 'previousTotalAmount';
    IF n = 0 THEN
        ALTER TABLE `OrderReturn` ADD COLUMN `previousTotalAmount` DOUBLE NULL;
    END IF;

    -- ---- OrderReturnItem: exchange bookkeeping ---------------------------
    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'OrderReturnItem' AND COLUMN_NAME = 'exchangeOrderItemId';
    IF n = 0 THEN
        ALTER TABLE `OrderReturnItem` ADD COLUMN `exchangeOrderItemId` VARCHAR(191) NULL;
    END IF;

    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'OrderReturnItem' AND COLUMN_NAME = 'exchangeProductId';
    IF n = 0 THEN
        ALTER TABLE `OrderReturnItem` ADD COLUMN `exchangeProductId` VARCHAR(191) NULL;
    END IF;

    SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'OrderReturnItem' AND COLUMN_NAME = 'exchangeSplit';
    IF n = 0 THEN
        ALTER TABLE `OrderReturnItem` ADD COLUMN `exchangeSplit` BOOLEAN NOT NULL DEFAULT false;
    END IF;

    -- ---- ProductSlugHistory table ----------------------------------------
    CREATE TABLE IF NOT EXISTS `ProductSlugHistory` (
        `id` VARCHAR(191) NOT NULL,
        `slug` VARCHAR(191) NOT NULL,
        `productId` VARCHAR(191) NOT NULL,
        `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        UNIQUE INDEX `ProductSlugHistory_slug_key`(`slug`),
        INDEX `ProductSlugHistory_productId_idx`(`productId`),
        PRIMARY KEY (`id`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

    -- ---- Order_smsVerified_idx -------------------------------------------
    SELECT COUNT(*) INTO n FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Order' AND INDEX_NAME = 'Order_smsVerified_idx';
    IF n = 0 THEN
        CREATE INDEX `Order_smsVerified_idx` ON `Order`(`smsVerified`);
    END IF;

    -- ---- ProductSlugHistory -> Product foreign key -----------------------
    SELECT COUNT(*) INTO n FROM information_schema.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'ProductSlugHistory'
        AND CONSTRAINT_NAME = 'ProductSlugHistory_productId_fkey';
    IF n = 0 THEN
        ALTER TABLE `ProductSlugHistory`
            ADD CONSTRAINT `ProductSlugHistory_productId_fkey`
            FOREIGN KEY (`productId`) REFERENCES `Product`(`id`)
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END$$

DELIMITER ;

CALL gbb_upgrade();
DROP PROCEDURE gbb_upgrade;
