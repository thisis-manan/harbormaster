import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InitialSchema1798675200000 } from './migrations/1798675200000-initial-schema';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        url: config.getOrThrow<string>('databaseUrl'),
        autoLoadEntities: true,
        migrations: [InitialSchema1798675200000],
        migrationsRun: true,
      }),
    }),
  ],
})
export class DatabaseModule {}
