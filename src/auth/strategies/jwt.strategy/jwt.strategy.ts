import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../../../users/users.service.js';

export interface AccessTokenPayload {
  sub: string;
  role: string;
  tv: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService, private readonly users: UsersService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
    });
  }

  async validate(payload: AccessTokenPayload) {
    const user = await this.users.findById(payload.sub);

    // tv mismatch means the password was reset after this token was issued.
    if (!user || user.tokenVersion !== payload.tv || !user.emailVerified) {
      throw new UnauthorizedException();
    }

    // The returned object becomes request.user.
    return { id: user.id, email: user.email, role: user.role };
  }
}
