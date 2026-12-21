import { Injectable, NotFoundException, BadRequestException, ForbiddenException,} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const USER_INFO_SELECT = {
  id: true,
  username: true,
  avatar: true,
} as const;

type UserInfos = {
  id: number;
  username: string;
  avatar: string | null;
};

@Injectable()
export class FriendsService {
    constructor(private readonly prisma: PrismaService) {}

    async getFriendsBlocks(userId: number) {
        const [requests, blocks] = await Promise.all([
            this.prisma.friendRequest.findMany({
                where: {
                    status: { in: ['PENDING', 'ACCEPTED'] },
                    OR: [{ senderId: userId }, { receiverId: userId }],
                },
                include: {
                    sender: { select: USER_INFO_SELECT },
                    receiver: { select: USER_INFO_SELECT },
                },
            }),
            this.prisma.blockedUserStatus.findMany({
                where: { blockerId: userId },
                include: { blocked: { select: USER_INFO_SELECT } },
            }),
        ]);
        const friends = new Map<number, UserInfos>();
        const comingRequests = new Map<number, UserInfos>();

        for (const request of requests){
            const otherUser = request.senderId === userId ? request.receiver : request.sender;
            if (request.status === 'ACCEPTED') {
                friends.set(otherUser.id, otherUser);
            }
            else if (request.receiverId === userId){
                comingRequests.set(otherUser.id, otherUser);
            }
        };
        const blocked = blocks.map((block) => block.blocked);
        return {friends: [...friends.values()], incomingRequests: [...comingRequests.values()], blocked};
    }

    async sendRequest(userId: number, targetId: number) {
        await this.canInteract(userId, targetId);
        const existing = await this.prisma.friendRequest.findFirst({
            where: {
                OR: [
                    { senderId: userId, receiverId: targetId },
                    { senderId: targetId, receiverId: userId },
                ],
            },
        });
        if (existing) {
            if (existing.status === 'PENDING') {
                if (existing.senderId === userId) {
                    return { status: 'PENDING' as const };
                }
                //si on l'a deja envoyé: on envoie PENDING. Si on nous l'a deja envoyé, on accepte
                await this.prisma.friendRequest.update({
                    where: { id: existing.id },
                    data: { status: 'ACCEPTED' }
                });
                return { status: 'ACCEPTED' as const };
            }
            if (existing.status === 'ACCEPTED') {
                return { status: 'ACCEPTED' as const };
            }
            if (existing.status === 'REJECTED') { //ancienne demande rejeter, on supprime pour relancer
                await this.prisma.friendRequest.delete({ where: { id: existing.id } });
            }
        }
        await this.prisma.friendRequest.create({
            data: {
                senderId: userId,
                receiverId: targetId,
                status: 'PENDING',
            },
        });
        return { status: 'PENDING' as const };
    }

    async acceptRequest(userId: number, requesterId: number) {
        const request = await this.prisma.friendRequest.findFirst({
            where: {
                senderId: requesterId,
                receiverId: userId,
                status: 'PENDING',
            },
        });
        if (!request) {
            throw new NotFoundException("Friendship Request not found");
        }
        await this.prisma.friendRequest.update({
            where: { id: request.id },
            data: { status: 'ACCEPTED' },
        });
        return { status: 'ACCEPTED' as const };
    }

    async rejectRequest(userId: number, requesterId: number): Promise<void> {
        const request = await this.prisma.friendRequest.findFirst({
            where: {
                senderId: requesterId,
                receiverId: userId,
                status: 'PENDING',
            },
        });
        if (!request) {
            throw new NotFoundException("Friendship Request not found");
        }
        await this.prisma.friendRequest.update({
            where: { id: request.id },
            data: { status: 'REJECTED' },
        });
    }

    async removeFriend(userId: number, friendId: number): Promise<void> {
        await this.prisma.friendRequest.deleteMany({
            where: {
                status: 'ACCEPTED',
                OR: [
                    { senderId: userId, receiverId: friendId },
                    { senderId: friendId, receiverId: userId },
                ],
            },
        });
    }

    async blockUser(userId: number, targetId: number): Promise<void> {
        if (userId === targetId) {
            throw new BadRequestException('Impossible de se bloquer soi-même');
        }
        await this.userExists(targetId);
        await this.prisma.$transaction([
            this.prisma.friendRequest.deleteMany({
                where: {
                    OR: [
                        { senderId: userId, receiverId: targetId },
                        { senderId: targetId, receiverId: userId },
                    ],
                },
            }),
            this.prisma.blockedUserStatus.upsert({
                where: {
                     blockerId_blockedId: {
                        blockerId: userId,
                        blockedId: targetId,
                    },
                },
                update: {},
                create: {
                    blockerId: userId,
                    blockedId: targetId,
                },
            }),
        ]);
    }

    async unblockUser(userId: number, targetId: number): Promise<void> {
        await this.prisma.blockedUserStatus.deleteMany({
            where: {
                blockerId: userId,
                blockedId: targetId,
            },
        });
    }

    private async canInteract(userId: number, targetId: number): Promise<void>{
        if (userId === targetId) {
            throw new BadRequestException('Impossible to add yourself');
        }
        await this.userExists(targetId);
        const block = await this.prisma.blockedUserStatus.findFirst({
            where: {
                OR: [
                    { blockerId: userId, blockedId: targetId },
                    { blockerId: targetId, blockedId: userId },
                ],
            },
        });
        if (block) {
            throw new ForbiddenException('Impossible too interact with this user');
        }
    }

    private async userExists(userId: number): Promise<void> {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { id: true },
        });
        if (!user) {
            throw new NotFoundException('Utilisateur introuvable');
        }
    }
}
