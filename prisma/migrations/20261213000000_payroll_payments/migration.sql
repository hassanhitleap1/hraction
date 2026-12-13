CREATE TABLE `PayrollPayment` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `salaryRecordId` INTEGER NOT NULL,
    `userId` INTEGER NOT NULL,
    `paidById` INTEGER NULL,
    `month` VARCHAR(7) NOT NULL,
    `amount` DECIMAL(12, 3) NOT NULL,
    `paidAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE INDEX `PayrollPayment_salaryRecordId_key`(`salaryRecordId`),
    INDEX `PayrollPayment_userId_month_idx`(`userId`, `month`),
    INDEX `PayrollPayment_paidById_idx`(`paidById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `PayrollPayment` ADD CONSTRAINT `PayrollPayment_salaryRecordId_fkey` FOREIGN KEY (`salaryRecordId`) REFERENCES `SalaryRecord`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `PayrollPayment` ADD CONSTRAINT `PayrollPayment_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `PayrollPayment` ADD CONSTRAINT `PayrollPayment_paidById_fkey` FOREIGN KEY (`paidById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
