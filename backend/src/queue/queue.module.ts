import { Module, Global } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { TasksService } from './tasks.service';
import { TasksProcessor } from './tasks.processor';
import { MailModule } from '../mail/mail.module';
import { SeedModule } from '../seed/seed.module';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('REDIS_HOST') || 'localhost',
          port: Number(config.get<string>('REDIS_PORT')) || 6379,
        },
      }),
    }),
    BullModule.registerQueue({ name: 'tasks' }),
    MailModule,
    SeedModule,
  ],
  providers: [TasksService, TasksProcessor],
  exports: [TasksService],
})
export class QueueModule {}
