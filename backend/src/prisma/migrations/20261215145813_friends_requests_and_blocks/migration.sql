/*
  Warnings:

  - A unique constraint covering the columns `[blockerId,blockedId]` on the table `BlockedUserStatus` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[senderId,receiverId]` on the table `FriendRequest` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "BlockedUserStatus_blockerId_blockedId_key" ON "BlockedUserStatus"("blockerId", "blockedId");

-- CreateIndex
CREATE UNIQUE INDEX "FriendRequest_senderId_receiverId_key" ON "FriendRequest"("senderId", "receiverId");
