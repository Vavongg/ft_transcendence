-- AlterTable
ALTER TABLE "User" ADD COLUMN     "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "twoFactorOtpAttemps" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "twoFactorOtpExpires" TIMESTAMP(3),
ADD COLUMN     "twoFactorSecret" TEXT,
ADD COLUMN     "twoFactorSecretOtp" TEXT;
