import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { InstancesModule } from '../instances/instances.module';
import { CommandsModule } from '../commands/commands.module';
import { ManagementFilesModule } from '../management-files/management-files.module';
import { ProfilesModule } from '../profiles/profiles.module';
import { DistributionModule } from '../distribution/distribution.module';
import { AuditsModule } from '../audits/audits.module';
import { UploadsModule } from '../uploads/uploads.module';
import { UsersModule } from '../users/users.module';
import { McpController } from './mcp.controller';
import { McpSettingsController } from './mcp-settings.controller';
import { McpAuthService } from './mcp-auth.service';
import { McpToolsService } from './mcp-tools.service';

@Module({
  imports: [
    SettingsModule,
    InstancesModule,
    CommandsModule,
    ManagementFilesModule,
    ProfilesModule,
    DistributionModule,
    AuditsModule,
    UploadsModule,
    UsersModule,
  ],
  controllers: [McpController, McpSettingsController],
  providers: [McpAuthService, McpToolsService],
  exports: [McpToolsService],
})
export class McpModule {}
