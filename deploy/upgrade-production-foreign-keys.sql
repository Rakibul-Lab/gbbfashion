-- ---------------------------------------------------------------------------
-- GBB Fashion — foreign key / nullability alignment
--
-- Run this AFTER deploy/upgrade-production.sql.
--
-- Fixes three places where the live database drifted from prisma/schema.prisma.
-- None of these are new features; they repair rules the application already
-- assumes are enforced:
--
--   1. OrderItem.productId is NOT NULL with ON DELETE RESTRICT, but the schema
--      declares it nullable with ON DELETE SET NULL. Today, deleting a product
--      that appears on any order fails with a foreign key error.
--
--   2. OrderReturn has no foreign key to Order. The schema declares
--      ON DELETE CASCADE, so deleting an order is leaving its return rows
--      behind as orphans.
--
--   3. OrderReturnItem has no foreign key to OrderReturn. Same problem.
--
-- Safe to run more than once — every step checks the current state first.
--
-- IMPORTANT: back up the database before running this.
--
-- Orphan rows: step 2 cannot create the foreign key while rows point at an
-- order that no longer exists. Those rows are already unreachable from the
-- app. Set @cleanup_orphans = 1 below to delete them. Left at 0, this script
-- reports the count and skips step 2 so nothing is destroyed without consent.
-- ---------------------------------------------------------------------------

SET @cleanup_orphans = 0;

DROP PROCEDURE IF EXISTS gbb_align_fks;

DELIMITER $$

CREATE PROCEDURE gbb_align_fks()
BEGIN
  DECLARE n INT DEFAULT 0;
  DECLARE orphans INT DEFAULT 0;

  -- ---- 1. OrderItem.productId -> nullable + ON DELETE SET NULL ------------
  SELECT COUNT(*) INTO n FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'OrderItem'
      AND COLUMN_NAME = 'productId'
      AND IS_NULLABLE = 'NO';

  IF n > 0 THEN
    -- The existing foreign key must go before the column can be made nullable.
    SELECT COUNT(*) INTO n FROM information_schema.TABLE_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA = DATABASE()
        AND TABLE_NAME = 'OrderItem'
        AND CONSTRAINT_NAME = 'OrderItem_productId_fkey';
    IF n > 0 THEN
      ALTER TABLE `OrderItem` DROP FOREIGN KEY `OrderItem_productId_fkey`;
    END IF;

    ALTER TABLE `OrderItem` MODIFY `productId` VARCHAR(191) NULL;
    SELECT 'OrderItem.productId is now nullable' AS step;
  ELSE
    SELECT 'OrderItem.productId already nullable - skipped' AS step;
  END IF;

  -- Recreate with the correct delete rule if it is missing or still RESTRICT.
  SELECT COUNT(*) INTO n FROM information_schema.REFERENTIAL_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND TABLE_NAME = 'OrderItem'
      AND CONSTRAINT_NAME = 'OrderItem_productId_fkey'
      AND DELETE_RULE = 'SET NULL';

  IF n = 0 THEN
    SELECT COUNT(*) INTO n FROM information_schema.TABLE_CONSTRAINTS
      WHERE CONSTRAINT_SCHEMA = DATABASE()
        AND TABLE_NAME = 'OrderItem'
        AND CONSTRAINT_NAME = 'OrderItem_productId_fkey';
    IF n > 0 THEN
      ALTER TABLE `OrderItem` DROP FOREIGN KEY `OrderItem_productId_fkey`;
    END IF;

    -- Clear any productId pointing at a product that is already gone,
    -- otherwise the new constraint cannot be validated.
    UPDATE `OrderItem` oi
       LEFT JOIN `Product` p ON p.id = oi.productId
       SET oi.productId = NULL
     WHERE oi.productId IS NOT NULL AND p.id IS NULL;

    ALTER TABLE `OrderItem`
      ADD CONSTRAINT `OrderItem_productId_fkey`
      FOREIGN KEY (`productId`) REFERENCES `Product`(`id`)
      ON DELETE SET NULL ON UPDATE CASCADE;
    SELECT 'OrderItem_productId_fkey set to ON DELETE SET NULL' AS step;
  ELSE
    SELECT 'OrderItem_productId_fkey already correct - skipped' AS step;
  END IF;

  -- ---- 2. OrderReturn -> Order, ON DELETE CASCADE -------------------------
  SELECT COUNT(*) INTO n FROM information_schema.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND TABLE_NAME = 'OrderReturn'
      AND CONSTRAINT_NAME = 'OrderReturn_orderId_fkey';

  IF n = 0 THEN
    SELECT COUNT(*) INTO orphans FROM `OrderReturn` r
      LEFT JOIN `Order` o ON o.id = r.orderId
     WHERE o.id IS NULL;

    IF orphans > 0 AND @cleanup_orphans = 0 THEN
      SELECT CONCAT(
        'SKIPPED OrderReturn foreign key: ', orphans,
        ' orphan row(s) reference a deleted order. ',
        'Set @cleanup_orphans = 1 at the top of this file to remove them, then re-run.'
      ) AS step;
    ELSE
      IF orphans > 0 THEN
        DELETE ri FROM `OrderReturnItem` ri
          JOIN `OrderReturn` r ON r.id = ri.returnId
          LEFT JOIN `Order` o ON o.id = r.orderId
         WHERE o.id IS NULL;

        DELETE r FROM `OrderReturn` r
          LEFT JOIN `Order` o ON o.id = r.orderId
         WHERE o.id IS NULL;

        SELECT CONCAT('Removed ', orphans, ' orphan OrderReturn row(s)') AS step;
      END IF;

      ALTER TABLE `OrderReturn`
        ADD CONSTRAINT `OrderReturn_orderId_fkey`
        FOREIGN KEY (`orderId`) REFERENCES `Order`(`id`)
        ON DELETE CASCADE ON UPDATE CASCADE;
      SELECT 'OrderReturn_orderId_fkey created' AS step;
    END IF;
  ELSE
    SELECT 'OrderReturn_orderId_fkey already exists - skipped' AS step;
  END IF;

  -- ---- 3. OrderReturnItem -> OrderReturn, ON DELETE CASCADE ---------------
  SELECT COUNT(*) INTO n FROM information_schema.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND TABLE_NAME = 'OrderReturnItem'
      AND CONSTRAINT_NAME = 'OrderReturnItem_returnId_fkey';

  IF n = 0 THEN
    SELECT COUNT(*) INTO orphans FROM `OrderReturnItem` ri
      LEFT JOIN `OrderReturn` r ON r.id = ri.returnId
     WHERE r.id IS NULL;

    IF orphans > 0 AND @cleanup_orphans = 0 THEN
      SELECT CONCAT(
        'SKIPPED OrderReturnItem foreign key: ', orphans,
        ' orphan row(s). Set @cleanup_orphans = 1 and re-run.'
      ) AS step;
    ELSE
      IF orphans > 0 THEN
        DELETE ri FROM `OrderReturnItem` ri
          LEFT JOIN `OrderReturn` r ON r.id = ri.returnId
         WHERE r.id IS NULL;
        SELECT CONCAT('Removed ', orphans, ' orphan OrderReturnItem row(s)') AS step;
      END IF;

      ALTER TABLE `OrderReturnItem`
        ADD CONSTRAINT `OrderReturnItem_returnId_fkey`
        FOREIGN KEY (`returnId`) REFERENCES `OrderReturn`(`id`)
        ON DELETE CASCADE ON UPDATE CASCADE;
      SELECT 'OrderReturnItem_returnId_fkey created' AS step;
    END IF;
  ELSE
    SELECT 'OrderReturnItem_returnId_fkey already exists - skipped' AS step;
  END IF;
END$$

DELIMITER ;

CALL gbb_align_fks();

DROP PROCEDURE IF EXISTS gbb_align_fks;
