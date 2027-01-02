ALTER TABLE `User`
  ADD COLUMN `company` VARCHAR(100) NOT NULL DEFAULT 'Action Group',
  ADD COLUMN `socialSecurityEmployerShare` DECIMAL(12, 3) NULL,
  ADD COLUMN `socialSecurityEmployeeShare` DECIMAL(12, 3) NULL,
  ADD COLUMN `socialSecurityContribution` DECIMAL(12, 3) NULL,
  ADD COLUMN `dependentCount` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `dependentContribution` DECIMAL(12, 3) NULL,
  ADD COLUMN `dependentEmployeeShare` DECIMAL(12, 3) NULL,
  ADD COLUMN `hasContract` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `contractDetails` TEXT NULL;
