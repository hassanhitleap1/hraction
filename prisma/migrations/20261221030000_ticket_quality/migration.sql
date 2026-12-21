ALTER TABLE `Ticket`
  DROP INDEX `Ticket_status_priority_createdAt_idx`,
  DROP COLUMN `priority`,
  ADD COLUMN `quality` TEXT NULL,
  ADD INDEX `Ticket_status_createdAt_idx` (`status`, `createdAt`);
