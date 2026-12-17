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
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { TodosService } from './todos.service';

/** To-dos of players and coaches. */
@Controller('todos')
@UseGuards(JwtAuthGuard)
export class TodosController {
  constructor(private readonly todos: TodosService) {}

  /** GET /todos – the user's to-dos plus trainings, missions, questions/reviews. */
  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.todos.list(user.id, user.role as string);
  }

  /** GET /todos/assigned – coach: to-dos given to players and teams. */
  @Get('assigned')
  assigned(@CurrentUser() user: AuthenticatedUser) {
    return this.todos.assigned(user.id, user.role as string);
  }

  /** GET /todos/targets – coach: players and teams. */
  @Get('targets')
  targets(@CurrentUser() user: AuthenticatedUser) {
    return this.todos.targets(user.id, user.role as string);
  }

  /** GET /todos/link-options?playerId=&teamId= */
  @Get('link-options')
  linkOptions(
    @CurrentUser() user: AuthenticatedUser,
    @Query('playerId') playerId?: string,
    @Query('teamId') teamId?: string,
  ) {
    return this.todos.linkOptions(user.id, user.role as string, {
      playerId,
      teamId,
    });
  }

  /** GET /todos/player/:playerId – coach: the player's to-dos from coaches. */
  @Get('player/:playerId')
  forPlayer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('playerId') playerId: string,
  ) {
    return this.todos.forPlayer(user.id, user.role as string, playerId);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.todos.create(user.id, user.role as string, body ?? {});
  }

  /** POST /todos/check – { key, done } */
  @Post('check')
  @HttpCode(HttpStatus.OK)
  check(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Record<string, unknown>,
  ) {
    return this.todos.check(user.id, user.role as string, body ?? {});
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.todos.update(user.id, user.role as string, id, body ?? {});
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query('scope') scope?: string,
  ) {
    return this.todos.remove(user.id, id, scope);
  }
}
