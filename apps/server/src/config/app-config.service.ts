import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AppConfigService {
  constructor(private readonly config: ConfigService) {}

  private get<T = string>(key: string, fallback: T): T {
    const raw = this.config.get<string>(key);
    if (raw === undefined || raw === null || raw === '') return fallback;
    return raw as unknown as T;
  }

  private num(key: string, fallback: number): number {
    const raw = this.config.get<string>(key);
    const n = raw === undefined ? NaN : Number(raw);
    return Number.isFinite(n) ? n : fallback;
  }

  private bool(key: string, fallback: boolean): boolean {
    const raw = this.config.get<string>(key);
    if (raw === undefined || raw === '') return fallback;
    return ['1', 'true', 'yes', 'on'].includes(raw.toLowerCase());
  }

  get httpPort(): number {
    return this.num('HTTP_PORT', 50050);
  }
  get grpcPort(): number {
    return this.num('GRPC_PORT', 50051);
  }
  get publicHttpUrl(): string {
    return this.get('PUBLIC_HTTP_URL', `http://127.0.0.1:${this.httpPort}`).replace(/\/+$/, '');
  }
  get publicGrpcUrl(): string {
    return this.get('PUBLIC_GRPC_URL', `http://127.0.0.1:${this.grpcPort}`).replace(/\/+$/, '');
  }

  get db() {
    return {
      host: this.get('DB_HOST', '127.0.0.1'),
      port: this.num('DB_PORT', 3306),
      username: this.get('DB_USER', 'root'),
      password: this.get('DB_PASSWORD', ''),
      database: this.get('DB_NAME', 'classisland_console'),
      synchronize: this.bool('DB_SYNC', true),
      logging: this.bool('DB_LOGGING', false),
    };
  }

  get jwtSecret(): string {
    return this.get('JWT_SECRET', 'classisland-console-dev-secret');
  }
  get jwtExpiresIn(): string {
    return this.get('JWT_EXPIRES_IN', '12h');
  }

  get pgpPassphrase(): string {
    return this.get('PGP_KEY_PASSPHRASE', '');
  }

  get adminUsername(): string {
    return this.get('ADMIN_USERNAME', 'admin');
  }
  get adminPassword(): string {
    return this.get('ADMIN_PASSWORD', 'admin12345');
  }

  get organizationName(): string {
    return this.get('ORGANIZATION_NAME', '示例学校');
  }
  get coreVersion(): string {
    return this.get('CORE_VERSION', '2.0.0.0');
  }
  get allowUnregisteredClients(): boolean {
    return this.bool('ALLOW_UNREGISTERED_CLIENTS', true);
  }
  get protocolName(): string {
    return this.get('PROTOCOL_NAME', 'Cyrene_MSP');
  }
  get protocolVersion(): string {
    return this.get('PROTOCOL_VERSION', '2.0.0.0');
  }
  get sessionIdleTimeoutSeconds(): number {
    return this.num('SESSION_IDLE_TIMEOUT_SECONDS', 90);
  }
  get seedDemo(): boolean {
    return this.bool('SEED_DEMO', false);
  }
  get corsOrigins(): string {
    return this.get('CORS_ORIGINS', '*');
  }
}
