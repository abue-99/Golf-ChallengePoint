import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { GameModule } from '../game/game.module';
import { RoundsController } from './rounds.controller';
import { RoundsService } from './rounds.service';

@Module({
  imports: [PrismaModule, AuthModule, GameModule],
  controllers: [RoundsController],
  providers: [RoundsService],
})
export class RoundsModule {}
