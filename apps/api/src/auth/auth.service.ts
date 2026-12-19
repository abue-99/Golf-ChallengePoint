import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { SignupDto } from './dto/signup.dto';
import type { Role } from '@challengepoint/db';
import { canSwitchView, effectiveRole } from './view-mode';
import { AuthenticatedUser } from './jwt.strategy';
import {
  InvalidCredentialsException,
  InvalidTokenException,
} from '../common/exceptions/auth.exception';

export interface TokenPair {
  accessToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async signup(
    dto: SignupDto,
  ): Promise<{ accessToken: string; user: AuthenticatedUser }> {
    // Check if user already exists
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (existingUser) {
      throw new BadRequestException('Email already in use');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(dto.password, 10);

    // Create user
    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase(),
        passwordHash,
        firstName: dto.firstName || 'User',
        lastName: dto.lastName || '',
        role: 'PLAYER',
      },
    });

    // Generate tokens
    const accessToken = this.generateAccessToken(
      user.id,
      user.email,
      user.role,
    );

    return {
      accessToken,
      user: { id: user.id, email: user.email, role: user.role },
    };
  }

  async login(
    dto: LoginDto,
  ): Promise<{ accessToken: string; user: AuthenticatedUser }> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (!user) {
      throw new InvalidCredentialsException();
    }

    const passwordMatch = await bcrypt.compare(
      dto.password,
      user.passwordHash || '',
    );
    if (!passwordMatch) {
      throw new InvalidCredentialsException();
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    });

    const role = effectiveRole(user);
    const accessToken = this.generateAccessToken(
      user.id,
      user.email,
      role,
      user.role,
    );

    return {
      accessToken,
      user: { id: user.id, email: user.email, role: role as Role },
    };
  }

  /**
   * `role` is the role the app uses now; `realRole` is set when a coach
   * uses the player view (see view-mode.ts).
   */
  generateAccessToken(
    userId: string,
    email: string,
    role: string,
    realRole?: string,
  ): string {
    const payload =
      realRole && realRole !== role
        ? { sub: userId, email, role, realRole }
        : { sub: userId, email, role };
    return this.jwtService.sign(payload, {
      secret: process.env.ACCESS_SECRET ?? 'fallback-access-secret',
      expiresIn: (process.env.ACCESS_TOKEN_EXPIRY ??
        '15m') as unknown as number,
    });
  }

  generateRefreshToken(userId: string): string {
    return this.jwtService.sign(
      { sub: userId },
      {
        secret: process.env.REFRESH_SECRET ?? 'fallback-refresh-secret',
        expiresIn: (process.env.REFRESH_TOKEN_EXPIRY ??
          '7d') as unknown as number,
      },
    );
  }

  async validateRefreshToken(
    token: string,
  ): Promise<AuthenticatedUser & { realRole: Role }> {
    try {
      const payload = this.jwtService.verify<{ sub: string }>(token, {
        secret: process.env.REFRESH_SECRET ?? 'fallback-refresh-secret',
      });

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
      });

      if (!user) {
        throw new InvalidTokenException();
      }

      return {
        id: user.id,
        email: user.email,
        role: effectiveRole(user) as Role,
        realRole: user.role,
      };
    } catch {
      throw new UnauthorizedException({
        statusCode: 401,
        message: 'Invalid or expired refresh token',
      });
    }
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        firstName: true,
        lastName: true,
        profileImage: true,
        gender: true,
        phoneNumber: true,
        timezone: true,
        country: true,
        createdAt: true,
        lastLogin: true,
        viewAs: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException({
        statusCode: 401,
        message: 'User not found',
      });
    }

    const { viewAs, ...rest } = user;
    return {
      ...rest,
      // The role the app works with; coaches in the player view get PLAYER.
      role: effectiveRole(user) as Role,
      realRole: user.role,
      canSwitchView: canSwitchView(user.role),
      view:
        effectiveRole({ role: user.role, viewAs }) === 'PLAYER' &&
        canSwitchView(user.role)
          ? ('PLAYER' as const)
          : ('COACH' as const),
    };
  }

  /**
   * Coach ↔ player view. Checks the real role in the database and returns
   * a new access token with the role for the chosen view.
   */
  async switchView(userId: string, view: unknown) {
    if (view !== 'PLAYER' && view !== 'COACH') {
      throw new BadRequestException('View must be PLAYER or COACH');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true },
    });
    if (!user) {
      throw new UnauthorizedException({
        statusCode: 401,
        message: 'User not found',
      });
    }
    if (!canSwitchView(user.role)) {
      throw new ForbiddenException('Only coaches can switch the view');
    }
    const viewAs = view === 'PLAYER' ? 'PLAYER' : null;
    await this.prisma.user.update({ where: { id: userId }, data: { viewAs } });
    const role = effectiveRole({ role: user.role, viewAs });
    return {
      accessToken: this.generateAccessToken(
        user.id,
        user.email,
        role,
        user.role,
      ),
      role,
      view,
    };
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const match = await bcrypt.compare(
      currentPassword,
      user.passwordHash || '',
    );
    if (!match) {
      throw new BadRequestException('Current password is incorrect');
    }

    const hash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: hash },
    });
  }

  async updateProfile(
    userId: string,
    data: {
      firstName?: string;
      lastName?: string;
      profileImage?: string | null;
      gender?: string | null;
      phoneNumber?: string | null;
      timezone?: string | null;
      country?: string | null;
      role?: string | null;
    },
  ) {
    const updateData: Record<string, unknown> = {};
    if (data.firstName !== undefined) updateData.firstName = data.firstName;
    if (data.lastName !== undefined) updateData.lastName = data.lastName;
    if (data.profileImage !== undefined)
      updateData.profileImage = data.profileImage;
    if (data.gender !== undefined) updateData.gender = data.gender;
    if (data.phoneNumber !== undefined)
      updateData.phoneNumber = data.phoneNumber;
    if (data.timezone !== undefined) updateData.timezone = data.timezone;
    if (data.country !== undefined) updateData.country = data.country;

    return this.prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        email: true,
        role: true,
        firstName: true,
        lastName: true,
        profileImage: true,
        gender: true,
        phoneNumber: true,
        timezone: true,
        country: true,
      },
    });
  }
}
