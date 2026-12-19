import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { RtkService } from './rtk.service';

/** DGV framework: stages, actual vs. target, tests, competence profiles. */
@Controller('rtk')
@UseGuards(JwtAuthGuard)
export class RtkController {
  constructor(private readonly rtk: RtkService) {}

  @Get('catalog')
  catalog() {
    return this.rtk.catalog();
  }

  /** GET /rtk/overview?playerId=&weeks=&tz= – players omit playerId. */
  @Get('overview')
  overview(
    @CurrentUser() user: AuthenticatedUser,
    @Query('playerId') playerId?: string,
    @Query('weeks') weeks?: string,
    @Query('tz') tz?: string,
  ) {
    return this.rtk.overview(
      user.id,
      user.role as string,
      playerId || user.id,
      {
        weeks: weeks ? Number(weeks) : undefined,
        timeZone: tz,
      },
    );
  }

  @Put('stage/:playerId')
  setStage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('playerId') playerId: string,
    @Body() body: { stage?: string | null },
  ) {
    return this.rtk.setStage(
      user.id,
      user.role as string,
      playerId,
      body?.stage ?? null,
    );
  }

  @Get('tests')
  listTests(
    @CurrentUser() user: AuthenticatedUser,
    @Query('playerId') playerId?: string,
  ) {
    return this.rtk.listTests(
      user.id,
      user.role as string,
      playerId || user.id,
    );
  }

  @Get('tests/team/:teamId')
  teamTests(
    @CurrentUser() user: AuthenticatedUser,
    @Param('teamId') teamId: string,
  ) {
    return this.rtk.teamTests(user.id, user.role as string, teamId);
  }

  @Post('tests')
  @HttpCode(HttpStatus.CREATED)
  addTest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.rtk.addTest(user.id, user.role as string, body ?? {});
  }

  @Post('tests/batch')
  @HttpCode(HttpStatus.CREATED)
  addTestBatch(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.rtk.addTestBatch(user.id, user.role as string, body ?? {});
  }

  @Delete('tests/:id')
  removeTest(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.rtk.removeTest(user.id, user.role as string, id);
  }

  @Get('profiles')
  listProfiles(
    @CurrentUser() user: AuthenticatedUser,
    @Query('playerId') playerId?: string,
  ) {
    return this.rtk.listProfiles(
      user.id,
      user.role as string,
      playerId || user.id,
    );
  }

  @Post('profiles')
  @HttpCode(HttpStatus.CREATED)
  createProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.rtk.createProfile(user.id, user.role as string, body ?? {});
  }

  @Get('profiles/:id')
  getProfile(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.rtk.getProfile(user.id, user.role as string, id);
  }

  @Patch('profiles/:id')
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.rtk.updateProfile(user.id, user.role as string, id, body ?? {});
  }

  @Delete('profiles/:id')
  removeProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.rtk.removeProfile(user.id, user.role as string, id);
  }
}
