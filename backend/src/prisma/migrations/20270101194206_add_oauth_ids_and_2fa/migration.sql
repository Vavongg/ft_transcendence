/*
  Warnings:

  - You are about to drop the column `twoFactorOtpAttemps` on the `User` table. All the data in the column will be lost.
  - You are about to drop the column `twoFactorSecretOtp` on the `User` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "User" DROP COLUMN "twoFactorOtpAttemps",
DROP COLUMN "twoFactorSecretOtp",
ADD COLUMN     "twoFactorOtpAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "twoFactorOtpHash" TEXT;
