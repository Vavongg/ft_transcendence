-- AlterTable
ALTER TABLE "User" ALTER COLUMN "avatar" SET DEFAULT 'red.png';

UPDATE "User"
SET "avatar" = 'red.png'
WHERE "avatar" IS NULL OR "avatar" = 'default-avatar.png';
