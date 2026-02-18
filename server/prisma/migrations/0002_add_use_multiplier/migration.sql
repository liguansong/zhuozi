-- Add useMultiplier field to Round table
ALTER TABLE `Round` ADD COLUMN `useMultiplier` BOOLEAN NOT NULL DEFAULT true;
