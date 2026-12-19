CREATE TABLE `AllowanceType` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `nameAr` VARCHAR(100) NOT NULL,
  `nameEn` VARCHAR(100) NOT NULL,
  `defaultAmount` DECIMAL(12, 3) NOT NULL DEFAULT 0,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Keep existing employee allowance names by migrating distinct names into the reusable catalog.
INSERT INTO `AllowanceType` (`nameAr`, `nameEn`, `defaultAmount`, `sortOrder`)
SELECT names.name, names.name, 0, ROW_NUMBER() OVER (ORDER BY names.name) - 1
FROM (SELECT DISTINCT `name` FROM `EmployeeAllowance`) AS names;

ALTER TABLE `EmployeeAllowance` ADD COLUMN `typeId` INTEGER NULL;

UPDATE `EmployeeAllowance` AS employeeAllowance
JOIN `AllowanceType` AS allowanceType
  ON allowanceType.`nameAr` = employeeAllowance.`name`
SET employeeAllowance.`typeId` = allowanceType.`id`;

ALTER TABLE `EmployeeAllowance` DROP COLUMN `name`;
ALTER TABLE `EmployeeAllowance` MODIFY COLUMN `typeId` INTEGER NOT NULL;
CREATE INDEX `EmployeeAllowance_typeId_idx` ON `EmployeeAllowance`(`typeId`);
ALTER TABLE `EmployeeAllowance`
  ADD CONSTRAINT `EmployeeAllowance_typeId_fkey`
  FOREIGN KEY (`typeId`) REFERENCES `AllowanceType`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
