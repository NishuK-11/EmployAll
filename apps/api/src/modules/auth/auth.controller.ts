import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Res,
  Header,
  Req,
  Headers,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { AuthService } from './auth.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
  ) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.authService.login(dto);

    const {
      refreshToken,
      refreshTokenExpiresIn,
      ...responseBody
    } = result;

    response.cookie('refresh_token', refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/auth',
      maxAge: refreshTokenExpiresIn * 1000,
    });

    return responseBody;
  }


  @Post('refresh')
    @HttpCode(HttpStatus.OK)
    @Header('Cache-Control', 'no-store')
    async refresh(
      @Req() request: Request,
      @Res({ passthrough: true }) response: Response,
      @Headers('x-employall-csrf') csrfHeader: string,
    ) {

      if (csrfHeader !== '1') {
        throw new ForbiddenException(
          'Required request header missing',
        );
      }

      const refreshToken: unknown =
        request.cookies?.refresh_token;

      if (typeof refreshToken !== 'string') {
        throw new UnauthorizedException(
          'Refresh token not found',
        );
      }

      const result =
        await this.authService.refresh(refreshToken);

      const {
        refreshToken: newRefreshToken,
        refreshTokenExpiresIn,
        ...responseBody
      } = result;

      response.cookie(
        'refresh_token',
        newRefreshToken,
        {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          path: '/auth',
          maxAge: refreshTokenExpiresIn * 1000,
        },
      );

      return responseBody;
    }



    @Post('logout')
@HttpCode(HttpStatus.OK)
@Header('Cache-Control', 'no-store')
async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Headers('x-employall-csrf') csrfHeader: string,
  ) {

    if (csrfHeader !== '1') {
      throw new ForbiddenException(
        'Required request header missing',
      );
    }

    const refreshToken: unknown =
      request.cookies?.refresh_token;

    const result = await this.authService.logout(
      typeof refreshToken === 'string'
        ? refreshToken
        : undefined,
    );

    response.clearCookie('refresh_token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/auth',
    });

    return result;
  }
}