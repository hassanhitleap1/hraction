ALTER TABLE `User`
  ADD COLUMN `workEndTime` VARCHAR(5) NULL;

ALTER TABLE `Task`
  ADD COLUMN `priority` ENUM('LOW', 'NORMAL', 'HIGH') NOT NULL DEFAULT 'NORMAL';

CREATE TABLE `TaskChecklistItem` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `taskId` INTEGER NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `isDone` BOOLEAN NOT NULL DEFAULT false,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `TaskChecklistItem_taskId_sortOrder_idx` (`taskId`, `sortOrder`),
  PRIMARY KEY (`id`),
  CONSTRAINT `TaskChecklistItem_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `TaskComment` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `taskId` INTEGER NOT NULL,
  `authorId` INTEGER NOT NULL,
  `body` TEXT NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `TaskComment_taskId_createdAt_idx` (`taskId`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `TaskComment_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `TaskComment_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `SalaryRecord`
  ADD COLUMN `overtimeHours` DECIMAL(8,2) NOT NULL DEFAULT 0,
  ADD COLUMN `overtimeAmount` DECIMAL(12,3) NOT NULL DEFAULT 0,
  ADD COLUMN `signedAt` DATETIME(3) NULL,
  ADD COLUMN `signedById` INTEGER NULL,
  ADD CONSTRAINT `SalaryRecord_signedById_fkey` FOREIGN KEY (`signedById`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `EmployeeDocument`
  ADD COLUMN `requiresSignature` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `signedAt` DATETIME(3) NULL,
  ADD COLUMN `signedById` INTEGER NULL,
  ADD CONSTRAINT `EmployeeDocument_signedById_fkey` FOREIGN KEY (`signedById`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE `AttendanceBreak` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `attendanceRecordId` INTEGER NOT NULL,
  `startedAt` DATETIME(3) NOT NULL,
  `endedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `AttendanceBreak_attendanceRecordId_startedAt_idx` (`attendanceRecordId`, `startedAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `AttendanceBreak_attendanceRecordId_fkey` FOREIGN KEY (`attendanceRecordId`) REFERENCES `AttendanceRecord` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `CustodyItem` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `userId` INTEGER NOT NULL,
  `assignedById` INTEGER NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `serialNumber` VARCHAR(100) NULL,
  `value` DECIMAL(12,3) NULL,
  `notes` TEXT NULL,
  `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `acceptedAt` DATETIME(3) NULL,
  `returnedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `CustodyItem_userId_returnedAt_idx` (`userId`, `returnedAt`),
  INDEX `CustodyItem_assignedById_idx` (`assignedById`),
  PRIMARY KEY (`id`),
  CONSTRAINT `CustodyItem_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `CustodyItem_assignedById_fkey` FOREIGN KEY (`assignedById`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `DisciplineRecord` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `userId` INTEGER NOT NULL,
  `createdById` INTEGER NOT NULL,
  `kind` ENUM('WARNING', 'REWARD') NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `reason` TEXT NOT NULL,
  `amount` DECIMAL(12,3) NULL,
  `month` VARCHAR(7) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `DisciplineRecord_userId_createdAt_idx` (`userId`, `createdAt`),
  INDEX `DisciplineRecord_kind_createdAt_idx` (`kind`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `DisciplineRecord_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `DisciplineRecord_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `OffboardingCase` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `userId` INTEGER NOT NULL,
  `reason` VARCHAR(100) NOT NULL,
  `lastWorkingDay` DATE NOT NULL,
  `settlementNote` TEXT NULL,
  `settlementAmount` DECIMAL(12,3) NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'OPEN',
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `OffboardingCase_userId_status_idx` (`userId`, `status`),
  INDEX `OffboardingCase_lastWorkingDay_idx` (`lastWorkingDay`),
  PRIMARY KEY (`id`),
  CONSTRAINT `OffboardingCase_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `OffboardingChecklistItem` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `caseId` INTEGER NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `isComplete` BOOLEAN NOT NULL DEFAULT false,
  `completedAt` DATETIME(3) NULL,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  INDEX `OffboardingChecklistItem_caseId_sortOrder_idx` (`caseId`, `sortOrder`),
  PRIMARY KEY (`id`),
  CONSTRAINT `OffboardingChecklistItem_caseId_fkey` FOREIGN KEY (`caseId`) REFERENCES `OffboardingCase` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
