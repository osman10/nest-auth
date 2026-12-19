import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const publicSelect = {
    id: true,
    email: true,
    name: true,
    role: true,
    emailVerified: true,
    avatarUrl: true,
    createdAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
    constructor(private readonly prisma: PrismaService) { }

    findByEmail(email: string) {
        return this.prisma.user.findUnique({ where: { email } });
    }

    findById(id: string) {
        return this.prisma.user.findUnique({ where: { id } });
    }

    create(data: Prisma.UserCreateInput) {
        return this.prisma.user.create({ data });
    }

    update(id: string, data: Prisma.UserUpdateInput) {
        return this.prisma.user.update({ where: { id }, data });
    }

    findPublicById(id: string) {
        return this.prisma.user.findUnique({ where: { id }, select: publicSelect });
    }

    findAll() {
        return this.prisma.user.findMany({
            select: publicSelect,
            orderBy: { createdAt: 'desc' },
        });
    }

    async upsertGoogleUser(p: {
        googleId: string;
        email: string;
        name?: string;
        avatarUrl?: string;
    }) {
        const byGoogle = await this.prisma.user.findUnique({ where: { googleId: p.googleId } });
        if (byGoogle) return byGoogle;

        const byEmail = await this.findByEmail(p.email);
        if (byEmail) {
            // Google has verified this address. If the existing local account was never
            // verified, someone may have pre-registered it with their own password, so
            // remove that password and revoke its sessions before linking.
            const trusted = byEmail.emailVerified;
            return this.update(byEmail.id, {
                googleId: p.googleId,
                emailVerified: true,
                avatarUrl: byEmail.avatarUrl ?? p.avatarUrl,
                ...(trusted ? {} : { passwordHash: null, tokenVersion: { increment: 1 } }),
            });
        }

        return this.create({
            email: p.email,
            name: p.name,
            googleId: p.googleId,
            avatarUrl: p.avatarUrl,
            emailVerified: true,
        });
    }
}
