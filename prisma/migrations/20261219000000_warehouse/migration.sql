CREATE TABLE `WarehouseItem` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(180) NOT NULL,
  `sku` VARCHAR(80) NULL,
  `unit` VARCHAR(40) NOT NULL DEFAULT 'piece',
  `quantity` DECIMAL(12, 3) NOT NULL DEFAULT 0,
  `isActive` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `WarehouseItem_sku_key` (`sku`),
  INDEX `WarehouseItem_isActive_name_idx` (`isActive`, `name`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `WarehouseMovement` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `itemId` INTEGER NOT NULL,
  `userId` INTEGER NOT NULL,
  `kind` VARCHAR(10) NOT NULL,
  `quantity` DECIMAL(12, 3) NOT NULL,
  `note` VARCHAR(500) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `WarehouseMovement_itemId_createdAt_idx` (`itemId`, `createdAt`),
  INDEX `WarehouseMovement_userId_createdAt_idx` (`userId`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `WarehouseMovement_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `WarehouseItem` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `WarehouseMovement_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
