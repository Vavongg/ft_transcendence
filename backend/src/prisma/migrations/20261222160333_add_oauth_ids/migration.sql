ALTER TABLE "User"
  ADD COLUMN "googleId" TEXT,
  ADD COLUMN "fortyTwoId" TEXT;

CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");
CREATE UNIQUE INDEX "User_fortyTwoId_key" ON "User"("fortyTwoId");
