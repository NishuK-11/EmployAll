import {
  Injectable,
  ConflictException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';

import * as bcrypt from 'bcrypt';

import { UsersService } from '../users/users.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { JwtService } from '@nestjs/jwt';
import { LoginDto } from './dto/login.dto.js';
import { SessionsService } from '../../sessions/sessions.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly sessionsService: SessionsService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();

    const existingUser =
      await this.usersService.findByEmail(email);

    if (existingUser) {
      throw new ConflictException(
        'Email already registered',
      );
    }

    if (Buffer.byteLength(dto.password, 'utf8') > 72) {
      throw new BadRequestException(
        'Password must not exceed 72 bytes',
      );
    }

    const passwordHash = await bcrypt.hash(
      dto.password,
      12,
    );

    try {
      const user = await this.usersService.createUser({
        name: dto.name.trim(),
        email,
        passwordHash,
      });

      return {
        message: 'User registered successfully',
        user,
      };
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Email already registered',
        );
      }

      throw error;
    }
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const user =
      await this.usersService.findByEmail(email);

    if (!user) {
      throw new UnauthorizedException(
        'Invalid email or password',
      );
    }

    if (Buffer.byteLength(dto.password, 'utf8') > 72) {
      throw new UnauthorizedException(
        'Invalid email or password',
      );
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException(
        'Invalid email or password',
      );
    }

    // STEP 1: Create session in Redis
    const session =
      await this.sessionsService.createSession(user.id);

    // STEP 2: Generate access token
    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      sid: session.sessionId,
    });

    // STEP 3: Return data to AuthController
    return {
      message: 'Login successful',
      accessToken,

      refreshToken: session.refreshToken,
      refreshTokenExpiresIn: session.expiresIn,

      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        roles: user.roles,
      },
    };
  }

  async refresh(refreshToken: string) {

    const session =
      await this.sessionsService.rotateRefreshToken(
        refreshToken,
      );

    const user =
      await this.usersService.findById(session.userId);

    if (!user) {
      await this.sessionsService.revokeSession(
        session.sessionId,
      );

      throw new UnauthorizedException(
        'User no longer exists',
      );
    }

    const accessToken =
      await this.jwtService.signAsync({
        sub: session.userId,
        sid: session.sessionId,
      });

    return {
      message: 'Token refreshed successfully',
      accessToken,
      refreshToken: session.refreshToken,
      refreshTokenExpiresIn: session.expiresIn,
    };
  }

  async logout(refreshToken?: string) {

    if (refreshToken) {
      await this.sessionsService.revokeByRefreshToken(
        refreshToken,
      );
    }

    return {
      message: 'Logout successful',
    };
  }
}