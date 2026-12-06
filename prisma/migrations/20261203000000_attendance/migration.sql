-- CreateTable
CREATE TABLE `AttendanceLocation` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `latitude` DECIMAL(9, 6) NOT NULL,
    `longitude` DECIMAL(9, 6) NOT NULL,
    `radiusMeters` INTEGER NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AttendanceRecord` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `date` DATE NOT NULL,
    `checkInAt` DATETIME(3) NOT NULL,
    `checkInLat` DECIMAL(9, 6) NOT NULL,
    `checkInLng` DECIMAL(9, 6) NOT NULL,
    `checkInAccuracy` INTEGER NULL,
    `checkInLocationId` INTEGER NULL,
    `checkOutAt` DATETIME(3) NULL,
    `checkOutLat` DECIMAL(9, 6) NULL,
    `checkOutLng` DECIMAL(9, 6) NULL,
    `checkOutAccuracy` INTEGER NULL,
    `checkOutLocationId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AttendanceRecord_userId_date_idx`(`userId`, `date`),
    INDEX `AttendanceRecord_date_idx`(`date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `AttendanceRecord` ADD CONSTRAINT `AttendanceRecord_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AttendanceRecord` ADD CONSTRAINT `AttendanceRecord_checkInLocationId_fkey` FOREIGN KEY (`checkInLocationId`) REFERENCES `AttendanceLocation`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AttendanceRecord` ADD CONSTRAINT `AttendanceRecord_checkOutLocationId_fkey` FOREIGN KEY (`checkOutLocationId`) REFERENCES `AttendanceLocation`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
