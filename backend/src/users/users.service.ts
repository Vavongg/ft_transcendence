import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export type Relationship ='self' | 'none' | 'friends' | 'blocked' | 'blocked_by';

const USER_INFO_SELECT = {
  id: true,
  username: true,
  avatar: true,
} as const;

const USER_PROFILE_SELECT = {
  id: true,
  username: true,
  avatar: true,
  elo: true,
  createdAt: true,
} as const;

type RelationshipMaps = {
  blockedByMe: Set<number>;
  blockedMe: Set<number>;
  friends: Set<number>;
};

@Injectable()
export class UsersService {
    constructor(private readonly prisma: PrismaService) {}

    async getMe(userId: number) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                username: true,
                email: true,
                avatar: true,
                elo: true,
                createdAt: true,
            },
        });

        if (!user) {
            throw new NotFoundException('Utilisateur introuvable');
        }
        return { user: { ...user, relationship: 'self' as const } };
    };

    async getUser(viewerId: number, targetId: number) {
        const [user, maps] = await Promise.all([
            this.prisma.user.findUnique({
                where: { id: targetId },
                select: USER_PROFILE_SELECT,
            }),
            this.loadRelationshipMaps(viewerId),
        ]);
        
        if (!user) {
            throw new NotFoundException('Utilisateur introuvable');
        }
        return { user: { ...user, relationship: this.findRelationship(viewerId, targetId, maps)}};
    };

    async listUsers(userId: number) {
        const [users, maps] = await Promise.all([
            this.prisma.user.findMany({
                orderBy: { username: 'asc' },
                select: USER_INFO_SELECT,
            }),
            this.loadRelationshipMaps(userId),
        ]);
        return { users: users.map((user) => ({...user, relationship: this.findRelationship(userId, user.id, maps),})),};
    };
    
    private async loadRelationshipMaps(userId: number): Promise<RelationshipMaps> {
        const [friends, blocks] = await Promise.all([
            this.prisma.friendRequest.findMany({
                where: {
                    status: 'ACCEPTED',
                    OR: [{senderId: userId}, {receiverId: userId}],
                },
                select: {
                    senderId: true,
                    receiverId: true,
                },
            }),
            this.prisma.blockedUserStatus.findMany({
                where: {
                    OR: [{ blockerId: userId}, {blockedId: userId}],
                },
                select: {
                    blockerId: true,
                    blockedId: true,
                },
            }),
        ]);

        const maps: RelationshipMaps = {
            blockedByMe: new Set(),
            blockedMe: new Set(),
            friends: new Set(),
        };

        for (const block of blocks){
            if (block.blockerId === userId) {
                maps.blockedByMe.add(block.blockedId);
            } 
            else {
                maps.blockedMe.add(block.blockerId);
            }
        }
        for (const request of friends) {
            const targetId = request.senderId === userId ? request.receiverId : request.senderId;
            maps.friends.add(targetId);
        }
        return maps;
    };

    private findRelationship(userId: number, targetId:number, maps: RelationshipMaps): Relationship{
        if (targetId === userId){ 
            return 'self';
        }
        if (maps.blockedByMe.has(targetId)){
            return 'blocked';
        }
        if (maps.blockedMe.has(targetId)){
            return 'blocked_by';
        }
        if (maps.friends.has(targetId)){
            return 'friends';
        }
        return 'none';
    };
}
