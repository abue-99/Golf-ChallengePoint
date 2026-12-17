import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { GameModule } from '../game/game.module';
import { CalendarModule } from '../calendar/calendar.module';
import { TodosController } from './todos.controller';
import { TodosService } from './todos.service';

@Module({
  imports: [PrismaModule, AuthModule, GameModule, CalendarModule],
  controllers: [TodosController],
  providers: [TodosService],
})
export class TodosModule {}
