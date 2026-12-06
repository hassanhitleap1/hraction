-- CreateTable
CREATE TABLE `_AttendanceLocationToUser` (
    `A` INTEGER NOT NULL,
    `B` INTEGER NOT NULL,

    UNIQUE INDEX `_AttendanceLocationToUser_AB_unique`(`A`, `B`),
    INDEX `_AttendanceLocationToUser_B_index`(`B`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `_AttendanceLocationToUser` ADD CONSTRAINT `_AttendanceLocationToUser_A_fkey` FOREIGN KEY (`A`) REFERENCES `AttendanceLocation`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `_AttendanceLocationToUser` ADD CONSTRAINT `_AttendanceLocationToUser_B_fkey` FOREIGN KEY (`B`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
