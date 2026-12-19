CREATE TABLE `DepartureLedger` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `userId` INTEGER NOT NULL,
  `year` INTEGER NOT NULL,
  `hours` DECIMAL(8, 2) NOT NULL,
  `note` VARCHAR(255) NOT NULL,
  `createdById` INTEGER NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `DepartureLedger_userId_year_key` (`userId`, `year`),
  INDEX `DepartureLedger_createdById_idx` (`createdById`),
  PRIMARY KEY (`id`),
  CONSTRAINT `DepartureLedger_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `DepartureLedger_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
