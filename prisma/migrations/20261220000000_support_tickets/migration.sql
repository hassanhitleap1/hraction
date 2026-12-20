CREATE TABLE `Ticket` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `requesterId` INTEGER NOT NULL,
  `category` ENUM('MAINTENANCE', 'HARDWARE', 'SOFTWARE', 'NETWORK', 'OTHER') NOT NULL,
  `description` TEXT NOT NULL,
  `priority` ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL') NOT NULL DEFAULT 'MEDIUM',
  `status` ENUM('NEW', 'IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED') NOT NULL DEFAULT 'NEW',
  `assigneeId` INTEGER NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `Ticket_requesterId_createdAt_idx` (`requesterId`, `createdAt`),
  INDEX `Ticket_status_priority_createdAt_idx` (`status`, `priority`, `createdAt`),
  INDEX `Ticket_assigneeId_status_idx` (`assigneeId`, `status`),
  PRIMARY KEY (`id`),
  CONSTRAINT `Ticket_requesterId_fkey` FOREIGN KEY (`requesterId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `Ticket_assigneeId_fkey` FOREIGN KEY (`assigneeId`) REFERENCES `User` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `TicketActivity` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `ticketId` INTEGER NOT NULL,
  `actorId` INTEGER NOT NULL,
  `action` VARCHAR(30) NOT NULL,
  `fromValue` VARCHAR(50) NULL,
  `toValue` VARCHAR(50) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX `TicketActivity_ticketId_createdAt_idx` (`ticketId`, `createdAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `TicketActivity_ticketId_fkey` FOREIGN KEY (`ticketId`) REFERENCES `Ticket` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `TicketActivity_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
