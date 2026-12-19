import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { User } from '../generated/prisma/client.js';
import type { Response } from 'express';
import { CurrentUser } from './decorators/current-user.decorator/current-user.decorator.js';
import { Public } from './decorators/public.decorator/public.decorator.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto/forgot-password.dto.js';
import { RegisterDto } from './dto/register.dto/register.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto/reset-password.dto.js';
import { TokenDto } from './dto/token.dto/token.dto.js';
import { GoogleAuthGuard } from './guards/google-auth/google-auth.guard.js';
import { LocalAuthGuard } from './guards/local-auth/local-auth.guard.js';
import { AuthService } from './auth.service.js';

@Public() // every route in this controller is public
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('verify-email')
  @HttpCode(200)
  verifyEmail(@Body() dto: TokenDto) {
    return this.auth.verifyEmail(dto.token);
  }

  @Post('resend-verification')
  @HttpCode(200)
  resendVerification(@Body() body: { email: string }) {
    return this.auth.resendVerification(body.email);
  }

  @UseGuards(LocalAuthGuard)
  @Post('login')
  @HttpCode(200)
  login(@CurrentUser() user: User) {
    return this.auth.login(user);
  }

  @Post('forgot-password')
  @HttpCode(200)
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto.email);
  }

  @Post('reset-password')
  @HttpCode(200)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto.token, dto.password);
  }

  // ---- Google OAuth ----

  @UseGuards(GoogleAuthGuard)
  @Get('google')
  googleLogin() {
    // Passport redirects to Google.
  }

  @UseGuards(GoogleAuthGuard)
  @Get('google/callback')
  async googleCallback(@CurrentUser() user: User, @Res() res: Response) {
    const accessToken = await this.auth.issueTokenForOAuthUser(user);
    const frontend = this.config.getOrThrow<string>('FRONTEND_URL');
    // The token goes in the URL fragment so it is not sent to servers or stored in logs.
    res.redirect(`${frontend}/auth/callback#token=${accessToken}`);
  }
}
