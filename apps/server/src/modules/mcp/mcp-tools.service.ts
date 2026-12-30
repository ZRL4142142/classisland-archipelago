import { Injectable, Logger } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  DEFAULT_NOTIFICATION,
  DATA_SOURCE_KINDS,
  DATA_SOURCE_LABELS,
  type CommandDto,
  type ConsoleCommandType,
  type DataSourceKind,
  type DistributionKind,
  type ScopeType,
  type SendNotificationPayload,
  type UserRole,
} from '@archipelago/shared';
import { InstancesService } from '../instances/instances.service';
import { CommandsService } from '../commands/commands.service';
import { ManagementFilesService } from '../management-files/management-files.service';
import { ProfilesService, type ProfileKind } from '../profiles/profiles.service';
import { DistributionService } from '../distribution/distribution.service';
import { AuditsService } from '../audits/audits.service';
import { UploadsService } from '../uploads/uploads.service';
import { SettingsService } from '../settings/settings.service';

/** 调用 MCP 工具的身份（长期 API Key 或用户 JWT） */
export interface McpIdentity {
  name: string;
  role: UserRole;
  via: 'api-key' | 'jwt';
}

interface ToolResult {
  [key: string]: unknown;
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
}

const KIND_ENUM = [...DATA_SOURCE_KINDS] as [DataSourceKind, ...DataSourceKind[]];
const PROFILE_KIND_ENUM: [ProfileKind, ...ProfileKind[]] = ['subjects', 'timelayouts', 'classplans'];
const DISTRIBUTION_KIND_ENUM: [DistributionKind, ...DistributionKind[]] = ['policy', 'credentials', 'defaultSettings', 'components'];
const SCOPE_ENUM: [ScopeType, ...ScopeType[]] = ['global', 'group', 'instance'];

export const MCP_TOOL_NAMES = [
  'get_console_overview',
  'list_instances',
  'get_instance',
  'list_groups',
  'send_notification',
  'send_command',
  'get_management_files',
  'update_management_file',
  'reset_management_file',
  'push_management_files',
  'list_profiles',
  'list_distribution_sets',
  'list_commands',
  'list_audits',
  'list_uploads',
  'get_upload',
] as const;

const WRITE_TOOLS = new Set<string>(['send_notification', 'send_command', 'update_management_file', 'reset_management_file', 'push_management_files']);

/** 会修改数据的工具需要 admin / teacher 角色 */
const WRITE_ROLES: UserRole[] = ['admin', 'teacher'];

@Injectable()
export class McpToolsService {
  private readonly logger = new Logger(McpToolsService.name);

  readonly toolNames = [...MCP_TOOL_NAMES];

  constructor(
    private readonly instances: InstancesService,
    private readonly commands: CommandsService,
    private readonly managementFiles: ManagementFilesService,
    private readonly profiles: ProfilesService,
    private readonly distribution: DistributionService,
    private readonly audits: AuditsService,
    private readonly uploads: UploadsService,
    private readonly settings: SettingsService,
  ) {}

  /** 为单次会话构建一个注册好全部工具的 MCP Server */
  buildServer(identity: McpIdentity): McpServer {
    const server = new McpServer(
      { name: 'classisland-archipelago', version: '1.0.0' },
      {
        instructions:
          '这是 ClassIsland 课堂多媒体屏集控平台的 MCP 服务器。可以用它查看终端在线状态、下发通知/命令、读写每台实例的集控文件（策略、凭据、默认设置、组件、课表、时间表、科目），以及查询审计与上传记录。' +
          '修改类操作（发送通知、下发命令、覆盖或还原集控文件）需要 admin 或 teacher 角色。',
      },
    );

    const register = <TShape extends z.ZodRawShape>(
      name: string,
      description: string,
      inputSchema: TShape,
      handler: (args: z.infer<z.ZodObject<TShape>>) => Promise<unknown>,
    ): void => {
      server.registerTool(
        name,
        {
          title: name,
          description,
          inputSchema: inputSchema as never,
          annotations: { readOnlyHint: !WRITE_TOOLS.has(name) },
        },
        (async (args: z.infer<z.ZodObject<TShape>>) => this.run(identity, name, () => handler(args ?? ({} as z.infer<z.ZodObject<TShape>>)))) as never,
      );
    };

    /* ---------- 总览与实例 ---------- */

    register(
      'get_console_overview',
      '获取集控平台总览：实例在线统计、近 24 小时命令/审计/上传数量、服务器组织名称、核心版本与协议地址。',
      {},
      async () => {
        const [stats, commandStats, audits24h, uploadsTotal, organizationName, coreVersion, httpUrl, grpcUrl, key] = await Promise.all([
          this.instances.stats(),
          this.commands.statsLast24h(),
          this.audits.countLast24h(),
          this.uploads.count(),
          this.settings.getOrganizationName(),
          this.settings.getCoreVersion(),
          this.settings.getHttpUrl(),
          this.settings.getGrpcUrl(),
          this.settings.getServerKeyInfo(),
        ]);
        return {
          organizationName,
          coreVersion,
          httpUrl,
          grpcUrl,
          keyFingerprint: key.fingerprint,
          instances: stats,
          commandsLast24h: commandStats,
          auditsLast24h: audits24h,
          uploadsTotal,
        };
      },
    );

    register(
      'list_instances',
      '列出已加入集控的 ClassIsland 终端（支持按名称/ID/CUID/MAC 搜索、按分组或在线状态过滤）。返回它们的在线状态、最近在线时间与各数据源版本号。',
      {
        search: z.string().optional().describe('按名称 / 客户端 ID / CUID / MAC 模糊搜索'),
        groupId: z.number().int().optional().describe('只返回该分组下的实例'),
        status: z.enum(['online', 'offline']).optional().describe('按在线状态过滤'),
        page: z.number().int().min(1).optional().describe('页码，默认 1'),
        pageSize: z.number().int().min(1).max(100).optional().describe('每页数量，默认 20，最大 100'),
      },
      async args => {
        const result = await this.instances.list({
          search: args.search,
          groupId: args.groupId,
          status: args.status,
          page: args.page ?? 1,
          pageSize: args.pageSize ?? 20,
        });
        return {
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
          items: result.items.map(item => ({
            id: item.id,
            cuid: item.cuid,
            clientId: item.clientId,
            name: item.name,
            groupId: item.groupId,
            groupName: item.groupName,
            online: item.online,
            lastSeenAt: item.lastSeenAt,
            mac: item.mac,
            remoteAddress: item.remoteAddress,
            note: item.note,
            versions: item.versions,
          })),
        };
      },
    );

    register(
      'get_instance',
      '查看单个实例的详细信息：会话、CUID、MAC、各数据源版本，以及实际生效的科目/时间表/课表/策略/凭据/设置/组件。',
      { id: z.number().int().describe('实例 ID（可用 list_instances 获取）') },
      async args => {
        const detail = await this.instances.detail(args.id);
        return detail;
      },
    );

    register('list_groups', '列出所有分组及每个分组内的实例数量。', {}, async () => {
      const groups = await this.instances.listGroups();
      return groups;
    });

    /* ---------- 命令 ---------- */

    register(
      'send_notification',
      '向实例、分组或全部实例下发通知（客户端弹窗提醒，可选语音/提示音/特效/置顶/紧急）。返回每个目标的投递结果。',
      {
        target: z.enum(['instance', 'group', 'all']).describe('目标类型：instance 单个实例 / group 分组 / all 全部实例'),
        ids: z.array(z.number().int()).optional().describe('当 target 为 instance 时为实例 ID 列表，为 group 时为分组 ID 列表；target=all 时忽略'),
        messageMask: z.string().default(DEFAULT_NOTIFICATION.messageMask).describe('通知标题（遮罩文本），默认“集控通知”'),
        messageContent: z.string().describe('通知正文内容'),
        durationSeconds: z.number().min(1).max(600).optional().describe('单次显示时长（秒），默认 5'),
        repeatCounts: z.number().int().min(1).max(20).optional().describe('重复次数，默认 1'),
        isEmergency: z.boolean().optional().describe('是否紧急通知（抢占优先级）'),
        isTopmost: z.boolean().optional().describe('是否置顶显示'),
        isSpeechEnabled: z.boolean().optional().describe('是否语音播报'),
        isSoundEnabled: z.boolean().optional().describe('是否播放提示音'),
        isEffectEnabled: z.boolean().optional().describe('是否播放通知特效'),
        note: z.string().optional().describe('备注，会记录到命令历史'),
      },
      async args => {
        const payload: SendNotificationPayload = {
          ...DEFAULT_NOTIFICATION,
          messageMask: args.messageMask || DEFAULT_NOTIFICATION.messageMask,
          messageContent: args.messageContent,
          durationSeconds: args.durationSeconds ?? DEFAULT_NOTIFICATION.durationSeconds,
          repeatCounts: args.repeatCounts ?? DEFAULT_NOTIFICATION.repeatCounts,
          isEmergency: args.isEmergency ?? false,
          isTopmost: args.isTopmost ?? false,
          isSpeechEnabled: args.isSpeechEnabled ?? DEFAULT_NOTIFICATION.isSpeechEnabled,
          isEffectEnabled: args.isEffectEnabled ?? DEFAULT_NOTIFICATION.isEffectEnabled,
          isSoundEnabled: args.isSoundEnabled ?? DEFAULT_NOTIFICATION.isSoundEnabled,
        };
        const dto = await this.commands.send(
          { target: { type: args.target, ids: args.ids }, type: 'notification', payload, note: args.note ?? '由 MCP 下发通知' },
          this.createdBy(identity),
        );
        return this.compactCommand(dto);
      },
    );

    register(
      'send_command',
      '向实例/分组/全部实例下发控制命令：restart 重启应用、dataUpdated 通知重新拉取集控数据、getClientConfig 获取客户端配置（会通过 ConfigUpload 回传）。',
      {
        target: z.enum(['instance', 'group', 'all']).describe('目标类型'),
        ids: z.array(z.number().int()).optional().describe('target=instance 时为实例 ID 列表，target=group 时为分组 ID 列表'),
        type: z.enum(['restart', 'dataUpdated', 'getClientConfig']).describe('命令类型'),
        configType: z.number().int().min(0).max(8).optional().describe('仅 getClientConfig 有效：1 应用设置 / 2 档案 / 3 当前组件 / 其它见 ConfigTypes'),
        note: z.string().optional().describe('备注'),
      },
      async args => {
        const type = args.type as ConsoleCommandType;
        const payload = type === 'getClientConfig' ? { configType: args.configType ?? 1 } : {};
        const dto = await this.commands.send(
          { target: { type: args.target, ids: args.ids }, type, payload: payload as never, note: args.note ?? `由 MCP 下发命令：${type}` },
          this.createdBy(identity),
        );
        return this.compactCommand(dto);
      },
    );

    /* ---------- 集控文件 ---------- */

    register(
      'get_management_files',
      '查看某台实例的集控清单（manifest）和 7 个数据文件的元信息：来源（override 实例覆盖 / resolved 平台生成 / default 默认内容）、版本号、大小与 URL。includeContent=true 时同时返回每个文件的完整 JSON 内容（可能较大）。',
      {
        instanceId: z.number().int().describe('实例 ID'),
        includeContent: z.boolean().optional().describe('是否包含每个文件的完整内容，默认 false'),
      },
      async args => {
        const described = await this.managementFiles.describeInstance(args.instanceId);
        return {
          instance: described.instance,
          manifestUrl: described.manifest.url,
          manifest: described.manifest.content,
          files: described.files.map(file => ({
            kind: file.kind,
            label: file.label,
            source: file.source,
            version: file.version,
            bytes: file.bytes,
            url: file.url,
            ...(args.includeContent ? { content: file.content } : {}),
          })),
        };
      },
    );

    register(
      'update_management_file',
      '把某台实例的某个集控数据文件覆盖为自定义内容（写入该实例的专属覆盖文件）。保存后该数据源版本 +1，在线客户端会自动收到数据更新通知。kind 取值：classplans 课表 / timelayouts 时间表 / subjects 科目 / policy 限制策略 / credentials 凭据 / defaultSettings 默认设置 / components 组件设置。content 必须是该文件格式的 JSON（对象或 JSON 字符串）。',
      {
        instanceId: z.number().int().describe('实例 ID'),
        kind: z.enum(KIND_ENUM).describe('数据源类型'),
        content: z.union([z.record(z.string(), z.unknown()), z.string()]).describe('文件内容：JSON 对象，或可直接解析的 JSON 字符串'),
        note: z.string().optional().describe('备注（仅用于日志）'),
      },
      async args => {
        const descriptor = await this.managementFiles.saveOverride(args.instanceId, args.kind, args.content);
        this.logger.log(`MCP 已覆盖实例 ${args.instanceId} 的 ${args.kind} 文件${args.note ? `（${args.note}）` : ''}`);
        return {
          kind: descriptor.kind,
          label: DATA_SOURCE_LABELS[args.kind],
          source: descriptor.source,
          version: descriptor.version,
          bytes: descriptor.bytes,
          url: descriptor.url,
          message: '已保存为实例覆盖，版本已递增，在线客户端会重新拉取该文件',
        };
      },
    );

    register(
      'reset_management_file',
      '删除某台实例某个数据文件的专属覆盖，回退为平台根据档案/分发数据自动生成的内容（版本 +1）。',
      { instanceId: z.number().int().describe('实例 ID'), kind: z.enum(KIND_ENUM).describe('数据源类型') },
      async args => {
        const descriptor = await this.managementFiles.removeOverride(args.instanceId, args.kind);
        return {
          kind: descriptor.kind,
          label: descriptor.label,
          source: descriptor.source,
          version: descriptor.version,
          bytes: descriptor.bytes,
          message: '已还原为平台生成的内容',
        };
      },
    );

    register(
      'push_management_files',
      '通知某台实例的在线客户端立即重新拉取集控清单与数据文件（等价于管理界面的“推送更新”按钮）。',
      { instanceId: z.number().int().describe('实例 ID') },
      async args => {
        const result = await this.managementFiles.pushUpdate(args.instanceId);
        return { ...result, instanceId: args.instanceId, message: '已向在线会话推送数据更新通知' };
      },
    );

    /* ---------- 档案与分发 ---------- */

    register(
      'list_profiles',
      '查询档案对象：subjects 科目 / timelayouts 时间表 / classplans 课表。可按分发范围和搜索词过滤。',
      {
        kind: z.enum(PROFILE_KIND_ENUM).describe('对象类型'),
        scopeType: z.enum(SCOPE_ENUM).optional().describe('分发范围类型过滤'),
        scopeId: z.string().optional().describe('分组 ID 或实例 CUID（scopeType 为 group/instance 时）'),
        search: z.string().optional().describe('按名称搜索'),
      },
      async args => {
        const query = { scopeType: args.scopeType, scopeId: args.scopeId, search: args.search };
        if (args.kind === 'subjects') return this.profiles.listSubjects(query);
        if (args.kind === 'timelayouts') return this.profiles.listTimeLayouts(query);
        return this.profiles.listClassPlans(query);
      },
    );

    register(
      'list_distribution_sets',
      '查询分发集合：policy 限制策略 / credentials 凭据 / defaultSettings 默认设置 / components 组件设置，包含各自的分发范围、启用状态、版本与 data。',
      { kind: z.enum(DISTRIBUTION_KIND_ENUM).describe('分发类型') },
      async args => this.distribution.list(args.kind, {}),
    );

    /* ---------- 历史记录 ---------- */

    register(
      'list_commands',
      '分页查询命令下发历史，含目标摘要与每个实例的投递结果（delivered / offline / failed）。',
      { page: z.number().int().min(1).optional().describe('页码，默认 1'), pageSize: z.number().int().min(1).max(100).optional().describe('每页数量，默认 20') },
      async args => {
        const result = await this.commands.list({ page: args.page ?? 1, pageSize: Math.min(args.pageSize ?? 20, 100) });
        return { total: result.total, page: result.page, pageSize: result.pageSize, items: result.items.map(item => this.compactCommand(item)) };
      },
    );

    register(
      'list_audits',
      '查询客户端上报的审计事件（授权、换课、档案更新、应用崩溃、插件安装等），可按实例与事件编号过滤。',
      {
        instanceId: z.number().int().optional().describe('只返回该实例的事件'),
        event: z.number().int().optional().describe('审计事件编号（如 4 应用设置更新、5 换课完成、9 应用崩溃）'),
        page: z.number().int().min(1).optional().describe('页码，默认 1'),
        pageSize: z.number().int().min(1).max(100).optional().describe('每页数量，默认 20'),
      },
      async args => this.audits.list({ instanceId: args.instanceId, event: args.event, page: args.page ?? 1, pageSize: Math.min(args.pageSize ?? 20, 100) }),
    );

    register(
      'list_uploads',
      '查询客户端通过 ConfigUpload 回传的配置记录（应用设置、档案等），返回元信息（不含完整内容；完整内容用 get_upload）。',
      {
        instanceId: z.number().int().optional().describe('只返回该实例的上传'),
        configType: z.number().int().optional().describe('配置类型：1 应用设置 / 2 档案 ...'),
        page: z.number().int().min(1).optional().describe('页码，默认 1'),
        pageSize: z.number().int().min(1).max(100).optional().describe('每页数量，默认 20'),
      },
      async args => {
        const result = await this.uploads.list({
          instanceId: args.instanceId,
          configType: args.configType,
          page: args.page ?? 1,
          pageSize: Math.min(args.pageSize ?? 20, 100),
        });
        return {
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
          items: result.items.map(item => ({
            id: item.id,
            instanceId: item.instanceId,
            instanceName: item.instanceName,
            cuid: item.cuid,
            configType: item.configType,
            configTypeName: item.configTypeName,
            requestGuid: item.requestGuid,
            bytes: Buffer.byteLength(item.payload ?? '', 'utf8'),
            createdAt: item.createdAt,
          })),
        };
      },
    );

    register(
      'get_upload',
      '读取某条客户端上传记录的完整内容（parsed 为解析后的 JSON，若无法解析则是原始 payload）。',
      { id: z.number().int().describe('上传记录 ID（可用 list_uploads 获取）') },
      async args => {
        const upload = await this.uploads.detail(args.id);
        return {
          id: upload.id,
          instanceId: upload.instanceId,
          instanceName: upload.instanceName,
          cuid: upload.cuid,
          configType: upload.configType,
          configTypeName: upload.configTypeName,
          requestGuid: upload.requestGuid,
          createdAt: upload.createdAt,
          parsed: upload.parsed,
          payload: upload.parsed ? undefined : upload.payload,
        };
      },
    );

    return server;
  }

  private createdBy(identity: McpIdentity): string {
    return `mcp:${identity.via === 'api-key' ? 'api-key' : identity.name}`;
  }

  private compactCommand(dto: CommandDto) {
    return {
      id: dto.id,
      type: dto.type,
      targetSummary: dto.targetSummary,
      note: dto.note,
      createdBy: dto.createdBy,
      createdAt: dto.createdAt,
      delivered: dto.delivered,
      offline: dto.offline,
      failed: dto.failed,
      results: dto.results.map(result => ({
        instanceId: result.instanceId,
        instanceName: result.instanceName,
        cuid: result.cuid,
        status: result.status,
        error: result.error,
      })),
    };
  }

  private async run(identity: McpIdentity, name: string, executor: () => Promise<unknown>): Promise<ToolResult> {
    if (WRITE_TOOLS.has(name) && !WRITE_ROLES.includes(identity.role)) {
      return {
        content: [{ type: 'text', text: `权限不足：${identity.name}（${identity.role}）不能执行会修改集控数据的工具 ${name}，需要 admin 或 teacher 角色。` }],
        isError: true,
      };
    }
    try {
      const data = await executor();
      this.logger.log(`MCP 工具 ${name} 调用成功（${this.createdBy(identity)}）`);
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`MCP 工具 ${name} 调用失败：${message}`);
      return { content: [{ type: 'text', text: `调用失败：${message}` }], isError: true };
    }
  }
}
