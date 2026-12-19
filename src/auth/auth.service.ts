import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { User } from '../generated/prisma/client.js';
import * as bcrypt from 'bcrypt';
import { MailService } from '../mail/mail.service.js';
import { UsersService } from '../users/users.service.js';
import { RegisterDto } from './dto/register.dto/register.dto.js';
import { AccessTokenPayload } from './strategies/jwt.strategy/jwt.strategy.js';

interface SignedTokenPayload {
    sub: string;
    purpose: 'email-verify' | 'password-reset';
    tv?: number;
}

@Injectable()
export class AuthService {
    constructor(
        private readonly users: UsersService,
        private readonly jwt: JwtService,
        private readonly config: ConfigService,
        private readonly mail: MailService,
    ) { }

    // ---------- Registration and email verification ----------

    async register(dto: RegisterDto) {
        const existing = await this.users.findByEmail(dto.email);
        if (existing) throw new ConflictException('Email already registered');

        const passwordHash = await bcrypt.hash(dto.password, 12);
        const user = await this.users.create({
            email: dto.email,
            name: dto.name,
            passwordHash,
        });

        await this.sendVerificationEmail(user.id, user.email);
        return { message: 'Registration successful. Please check your email to verify your account.' };
    }

    async verifyEmail(token: string) {
        const payload = await this.verifyToken(token, 'JWT_VERIFY_SECRET', 'email-verify');
        const user = await this.users.findById(payload.sub);
        if (!user) throw new BadRequestException('Invalid or expired token');

        if (!user.emailVerified) {
            await this.users.update(user.id, { emailVerified: true });
        }
        return { message: 'Email verified successfully' };
    }

    async resendVerification(email: string) {
        const user = await this.users.findByEmail(email);
        if (user && !user.emailVerified) {
            await this.sendVerificationEmail(user.id, user.email);
        }
        // Same response whether or not the account exists, to prevent enumeration.
        return { message: 'If the account exists and is unverified, a new email has been sent.' };
    }

    // ---------- Login ----------

    async validateUser(email: string, password: string): Promise<User | null> {
        const user = await this.users.findByEmail(email);
        if (!user?.passwordHash) return null;

        const ok = await bcrypt.compare(password, user.passwordHash);
        return ok ? user : null;
    }

    async login(user: User) {
        if (!user.emailVerified) {
            throw new ForbiddenException('Please verify your email before logging in');
        }
        return {
            accessToken: await this.signAccessToken(user),
            user: this.toPublicUser(user),
        };
    }

    signAccessToken(user: Pick<User, 'id' | 'role' | 'tokenVersion'>) {
        const payload: AccessTokenPayload = {
            sub: user.id,
            role: user.role,
            tv: user.tokenVersion,
        };
        return this.jwt.signAsync(payload); // secret comes from JwtModule config
    }

    // ---------- Forgot and reset password ----------

    async forgotPassword(email: string) {
        const user = await this.users.findByEmail(email);
        if (user) {
            const token = await this.jwt.signAsync(
                { sub: user.id, purpose: 'password-reset', tv: user.tokenVersion } satisfies SignedTokenPayload,
                {
                    secret: this.config.getOrThrow<string>('JWT_RESET_SECRET'),
                    expiresIn: '15m',
                },
            );
            const url = `${this.config.getOrThrow<string>('FRONTEND_URL')}/reset-password?token=${token}`;
            await this.mail.send(
                user.email,
                'Reset your password',
                `<p>Click the link below to reset your password. It expires in 15 minutes.</p>
         <p><a href="${url}">${url}</a></p>
         <p>If you did not request this, you can ignore this email.</p>`,
            );
        }
        // Same response whether or not the account exists.
        return { message: 'If an account exists for that email, a reset link has been sent.' };
    }

    async resetPassword(token: string, newPassword: string) {
        const payload = await this.verifyToken(token, 'JWT_RESET_SECRET', 'password-reset');
        const user = await this.users.findById(payload.sub);

        // A changed tokenVersion means this link was already used or a newer reset was requested.
        if (!user || user.tokenVersion !== payload.tv) {
            throw new BadRequestException('Invalid or expired token');
        }

        await this.users.update(user.id, {
            passwordHash: await bcrypt.hash(newPassword, 12),
            emailVerified: true, // the user proved control of the inbox
            tokenVersion: { increment: 1 }, // invalidates this token and all active sessions
        });

        return { message: 'Password has been reset. Please log in again.' };
    }

    // ---------- Google OAuth ----------

    async issueTokenForOAuthUser(user: User) {
        return this.signAccessToken(user);
    }

    // ---------- Helpers ----------

    private async sendVerificationEmail(userId: string, email: string) {
        const token = await this.jwt.signAsync(
            { sub: userId, purpose: 'email-verify' } satisfies SignedTokenPayload,
            {
                secret: this.config.getOrThrow<string>('JWT_VERIFY_SECRET'),
                expiresIn: '24h',
            },
        );
        const url = `${this.config.getOrThrow<string>('FRONTEND_URL')}/verify-email?token=${token}`;
        await this.mail.send(
            email,
            'Verify your email',
            `<p>Welcome! Please verify your email address:</p>
       <p><a href="${url}">${url}</a></p>`,
        );
    }

    private async verifyToken(
        token: string,
        secretKey: 'JWT_VERIFY_SECRET' | 'JWT_RESET_SECRET',
        purpose: SignedTokenPayload['purpose'],
    ): Promise<SignedTokenPayload> {
        try {
            const payload = await this.jwt.verifyAsync<SignedTokenPayload>(token, {
                secret: this.config.getOrThrow<string>(secretKey),
            });
            if (payload.purpose !== purpose) throw new Error('Wrong token purpose');
            return payload;
        } catch {
            throw new BadRequestException('Invalid or expired token');
        }
    }

    private toPublicUser(user: User) {
        const { passwordHash, tokenVersion, googleId, ...rest } = user;
        return rest;
    }
}
