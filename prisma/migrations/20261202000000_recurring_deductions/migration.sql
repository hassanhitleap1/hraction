-- AlterTable
ALTER TABLE `SalaryRecord` ADD COLUMN `recurring` DECIMAL(12, 3) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `DeductionType` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nameAr` VARCHAR(100) NOT NULL,
    `nameEn` VARCHAR(100) NOT NULL,
    `defaultAmount` DECIMAL(12, 3) NOT NULL DEFAULT 0,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RecurringDeduction` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `typeId` INTEGER NOT NULL,
    `amount` DECIMAL(12, 3) NOT NULL,
    `startMonth` VARCHAR(7) NOT NULL,
    `endMonth` VARCHAR(7) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `RecurringDeduction_userId_idx`(`userId`),
    INDEX `RecurringDeduction_typeId_idx`(`typeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `RecurringDeduction` ADD CONSTRAINT `RecurringDeduction_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RecurringDeduction` ADD CONSTRAINT `RecurringDeduction_typeId_fkey` FOREIGN KEY (`typeId`) REFERENCES `DeductionType`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
