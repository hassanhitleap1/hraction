ALTER TABLE `Ticket`
  MODIFY `status` ENUM('NEW', 'IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED', 'REJECTED') NOT NULL DEFAULT 'NEW',
  ADD COLUMN `departmentId` INTEGER NULL,
  ADD COLUMN `dueDate` DATE NULL,
  ADD INDEX `Ticket_departmentId_status_idx` (`departmentId`, `status`),
  ADD CONSTRAINT `Ticket_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE `Ticket`
JOIN `User` ON `User`.`id` = `Ticket`.`requesterId`
SET `Ticket`.`departmentId` = `User`.`departmentId`;