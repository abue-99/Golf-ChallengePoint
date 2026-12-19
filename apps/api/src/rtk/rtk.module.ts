import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { GameModule } from '../game/game.module';
import { RtkController } from './rtk.controller';
import { RtkService } from './rtk.service';

@Module({
  imports: [PrismaModule, AuthModule, GameModule],
  controllers: [RtkController],
  providers: [RtkService],
})
export class RtkModule {}
