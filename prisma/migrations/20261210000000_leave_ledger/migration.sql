-- CreateTable
CREATE TABLE `LeaveLedger` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `year` INTEGER NOT NULL,
    `leaveType` ENUM('ANNUAL', 'SICK') NOT NULL,
    `kind` ENUM('OPENING', 'ADJUSTMENT', 'CARRY_IN', 'EXPIRED') NOT NULL,
    `days` DECIMAL(6, 2) NOT NULL,
    `note` VARCHAR(255) NULL,
    `createdById` INTEGER NULL,
    `systemKey` VARCHAR(64) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `LeaveLedger_systemKey_key`(`systemKey`),
    INDEX `LeaveLedger_userId_year_idx`(`userId`, `year`),
    INDEX `LeaveLedger_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `LeaveLedger` ADD CONSTRAINT `LeaveLedger_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeaveLedger` ADD CONSTRAINT `LeaveLedger_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

