import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { AVATAR_DIR, avatarFilePath, detectAvatarExtension, isValidAvatarFilename, MAX_AVATAR_SIZE, storedAvatarFilename, type AvatarUpload} from './avatar';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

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
  bio: true,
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
                bio: true,
                elo: true,
                createdAt: true,
            },
        });

        if (!user) {
            throw new NotFoundException('Utilisateur introuvable');
        }
        return { user: { ...user, relationship: 'self' as const } };
    };

    async updateMe(userId: number, dto: UpdateProfileDto) {
    try {
        const user = await this.prisma.user.update({
            where: { id: userId },
            data: { bio: dto.bio },
            select: {
                id: true,
                username: true,
                email: true,
                avatar: true,
                bio: true,
                elo: true,
                createdAt: true,
            },
        });
        return { user: { ...user, relationship: 'self' as const } };
    } catch (error) {
        if (
            typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            error.code === 'P2025'
        ) {
            throw new NotFoundException('Utilisateur introuvable');
        }
        throw error;
    }
}

    async updateAvatar(userId: number, file: AvatarUpload | undefined) {
    if (!file || file.buffer.length === 0) {
        throw new BadRequestException('Avatar file is required');
    }
    if (file.size > MAX_AVATAR_SIZE) {
        throw new BadRequestException('Avatar must be 2 MB or smaller');
    }

    const extension = detectAvatarExtension(file.buffer);
    if (!extension) {
        throw new BadRequestException(
            'Avatar must be a PNG or JPEG image',
        );
    }
    const current = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { avatar: true },
    });
    if (!current) {
        throw new NotFoundException('Utilisateur introuvable');
    }

    await mkdir(AVATAR_DIR, { recursive: true });
    const filename = `${randomUUID()}.${extension}`;
    const filePath = avatarFilePath(filename);
    await writeFile(filePath, file.buffer);

    try {
        const user = await this.prisma.user.update({
            where: { id: userId },
            data: { avatar: `/api/users/avatar/${filename}` },
            select: {
                id: true,
                username: true,
                email: true,
                avatar: true,
                bio: true,
                elo: true,
                createdAt: true,
            },
        });
        const oldFilename = storedAvatarFilename(current.avatar);
        if (oldFilename && oldFilename !== filename) {
            await unlink(avatarFilePath(oldFilename)).catch(() => undefined);
        }
        return { user: { ...user, relationship: 'self' as const } };
    } catch (error) {
        await unlink(filePath).catch(() => undefined);
        throw error;
    }
}
getAvatarPath(filename: string): string {
    if (!isValidAvatarFilename(filename)) {
        throw new NotFoundException('Avatar introuvable');
    }
    return avatarFilePath(filename);
}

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
