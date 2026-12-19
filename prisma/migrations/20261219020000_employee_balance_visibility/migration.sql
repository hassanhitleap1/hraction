ALTER TABLE `User`
  ADD COLUMN `showAnnualBalance` BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN `showDepartureBalance` BOOLEAN NOT NULL DEFAULT true;
