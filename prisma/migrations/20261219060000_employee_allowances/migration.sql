CREATE TABLE `EmployeeAllowance` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `userId` INTEGER NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `amount` DECIMAL(12, 3) NOT NULL,
  `startMonth` VARCHAR(7) NOT NULL,
  `endMonth` VARCHAR(7) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `EmployeeAllowance_userId_startMonth_endMonth_idx` (`userId`, `startMonth`, `endMonth`),
  PRIMARY KEY (`id`),
  CONSTRAINT `EmployeeAllowance_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `SalaryRecord`
  ADD COLUMN `allowances` DECIMAL(12, 3) NOT NULL DEFAULT 0;
