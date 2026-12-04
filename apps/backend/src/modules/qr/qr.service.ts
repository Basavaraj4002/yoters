import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import * as crypto from 'crypto';

export interface QrTokenPayload {
  restaurantId: string;
  tableId: string;
  tableNumber: string;
  version: number;
  iat: number;
  exp: number;
}

export interface ValidatedQrResult {
  valid: boolean;
  restaurantId: string;
  restaurantName: string;
  tableId: string;
  tableNumber: string;
  seatingCapacity: number;
}

@Injectable()
export class QrService {
  private readonly logger = new Logger(QrService.name);
  private readonly signingSecret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService,
  ) {
    this.signingSecret = this.configService.get<string>(
      'jwt.qrSecret',
      'yoters_dev_qr_signing_secret_key_12345',
    );
  }

  private base64UrlEncode(str: string): string {
    return Buffer.from(str)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  }

  private base64UrlDecode(str: string): string {
    let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) {
      base64 += '=';
    }
    return Buffer.from(base64, 'base64').toString('utf8');
  }

  private signPayload(payloadString: string): string {
    return crypto
      .createHmac('sha256', this.signingSecret)
      .update(payloadString)
      .digest('base64url');
  }

  async generateTableQrToken(
    restaurantId: string,
    tableId: string,
    expiresInDays: number = 90,
    actorId?: string,
  ) {
    if (!tableId || tableId === 'undefined' || tableId === 'null') {
      throw new BadRequestException('A valid tableId is required to generate a QR code.');
    }
    if (!restaurantId || restaurantId === 'undefined' || restaurantId === 'null') {
      throw new BadRequestException('A valid restaurantId is required to generate a QR code.');
    }

    const table = await this.prisma.restaurantTable.findUnique({
      where: { id: tableId },
      include: { restaurant: true },
    });

    if (!table || table.restaurantId !== restaurantId) {
      throw new NotFoundException('Table not found for this restaurant');
    }

    if (!table.isActive) {
      throw new ConflictException(`Table ${table.tableNumber} is marked inactive`);
    }

    const now = Date.now();
    const exp = now + expiresInDays * 24 * 60 * 60 * 1000;

    const payload: QrTokenPayload = {
      restaurantId,
      tableId,
      tableNumber: table.tableNumber,
      version: 1,
      iat: now,
      exp,
    };

    const payloadB64 = this.base64UrlEncode(JSON.stringify(payload));
    const signature = this.signPayload(payloadB64);
    const token = `${payloadB64}.${signature}`;

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    // Revoke older tokens for this table to enforce single-active-token hygiene
    await this.prisma.qrToken.updateMany({
      where: { tableId, isRevoked: false },
      data: { isRevoked: true },
    });

    // Store new active token record
    await this.prisma.qrToken.create({
      data: {
        restaurantId,
        tableId,
        tokenHash,
        version: 1,
        isRevoked: false,
      },
    });

    if (actorId) {
      await this.auditService.logAction({
        actorId,
        action: 'QR_TOKEN_GENERATED',
        resourceType: 'restaurant_table',
        resourceId: tableId,
        payload: { restaurantId, tableNumber: table.tableNumber, tokenHash },
      });
    }

    this.logger.log(`Generated secure HMAC QR token for Restaurant ${restaurantId}, Table ${table.tableNumber}`);

    return {
      token,
      tokenHash,
      restaurantId,
      tableId,
      tableNumber: table.tableNumber,
      expiresAt: new Date(exp).toISOString(),
    };
  }

  async validateQrToken(token: string): Promise<ValidatedQrResult> {
    if (!token || typeof token !== 'string') {
      throw new UnauthorizedException('Missing QR token');
    }

    const parts = token.split('.');
    if (parts.length !== 2) {
      throw new UnauthorizedException('Malformed QR token structure');
    }

    const [payloadB64, signature] = parts;
    const expectedSignature = this.signPayload(payloadB64);

    // Cryptographic HMAC SHA-256 verification with constant-time equality check
    let signaturesMatch = false;
    try {
      signaturesMatch = crypto.timingSafeEqual(
        Buffer.from(signature, 'utf8'),
        Buffer.from(expectedSignature, 'utf8'),
      );
    } catch {
      signaturesMatch = false;
    }

    if (!signaturesMatch) {
      this.logger.warn('Rejected QR token with invalid cryptographic HMAC signature');
      throw new UnauthorizedException('Invalid QR token cryptographic signature');
    }

    let payload: QrTokenPayload;
    try {
      payload = JSON.parse(this.base64UrlDecode(payloadB64));
    } catch {
      throw new UnauthorizedException('Invalid QR token JSON payload');
    }

    // Expiry verification
    if (payload.exp && payload.exp < Date.now()) {
      throw new UnauthorizedException('QR token has expired. Please request a fresh QR code.');
    }

    // Database revocation and existence check
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const qrRecord = await this.prisma.qrToken.findUnique({
      where: { tokenHash },
      include: {
        table: true,
        restaurant: true,
      },
    });

    if (!qrRecord) {
      // In dev mode without database seed, verify against DB table
      const fallbackTable = await this.prisma.restaurantTable.findUnique({
        where: { id: payload.tableId },
        include: { restaurant: true },
      });

      if (!fallbackTable || fallbackTable.restaurantId !== payload.restaurantId) {
        throw new UnauthorizedException('QR token refers to an invalid table or restaurant');
      }

      return {
        valid: true,
        restaurantId: payload.restaurantId,
        restaurantName: fallbackTable.restaurant.name,
        tableId: payload.tableId,
        tableNumber: fallbackTable.tableNumber,
        seatingCapacity: fallbackTable.seatingCapacity,
      };
    }

    if (qrRecord.isRevoked) {
      throw new UnauthorizedException('This table QR code has been revoked or re-generated by restaurant staff');
    }

    if (!qrRecord.table.isActive) {
      throw new ConflictException(`Table ${qrRecord.table.tableNumber} is currently out of service`);
    }

    if (!qrRecord.restaurant.isAcceptingOrders) {
      throw new ConflictException(`Restaurant "${qrRecord.restaurant.name}" is currently closed`);
    }

    return {
      valid: true,
      restaurantId: qrRecord.restaurantId,
      restaurantName: qrRecord.restaurant.name,
      tableId: qrRecord.tableId,
      tableNumber: qrRecord.table.tableNumber,
      seatingCapacity: qrRecord.table.seatingCapacity,
    };
  }

  async revokeTableTokens(restaurantId: string, tableId: string, actorId: string) {
    if (!tableId || tableId === 'undefined' || tableId === 'null') {
      throw new BadRequestException('A valid tableId is required to revoke QR tokens.');
    }
    if (!restaurantId || restaurantId === 'undefined' || restaurantId === 'null') {
      throw new BadRequestException('A valid restaurantId is required to revoke QR tokens.');
    }

    const table = await this.prisma.restaurantTable.findUnique({
      where: { id: tableId },
    });

    if (!table || table.restaurantId !== restaurantId) {
      throw new NotFoundException('Table not found for this restaurant');
    }

    const updated = await this.prisma.qrToken.updateMany({
      where: { tableId, isRevoked: false },
      data: { isRevoked: true },
    });

    await this.auditService.logAction({
      actorId,
      action: 'QR_TOKENS_REVOKED',
      resourceType: 'restaurant_table',
      resourceId: tableId,
      payload: { restaurantId, tableNumber: table.tableNumber, revokedCount: updated.count },
    });

    return {
      message: `Revoked ${updated.count} active QR tokens for Table ${table.tableNumber}`,
      revokedCount: updated.count,
    };
  }

  async getTableQrStatus(restaurantId: string, tableId: string) {
    if (!tableId || tableId === 'undefined' || tableId === 'null') {
      throw new BadRequestException('A valid tableId is required to get QR status.');
    }
    if (!restaurantId || restaurantId === 'undefined' || restaurantId === 'null') {
      throw new BadRequestException('A valid restaurantId is required to get QR status.');
    }

    const table = await this.prisma.restaurantTable.findUnique({
      where: { id: tableId },
      include: {
        qrTokens: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });

    if (!table || table.restaurantId !== restaurantId) {
      throw new NotFoundException('Table not found for this restaurant');
    }

    const activeToken = table.qrTokens.find((t) => !t.isRevoked);
    const totalCount = await this.prisma.qrToken.count({
      where: { tableId },
    });

    return {
      tableId,
      tableNumber: table.tableNumber,
      seatingCapacity: table.seatingCapacity,
      isActive: table.isActive,
      hasActiveToken: !!activeToken,
      activeTokenHash: activeToken?.tokenHash || null,
      generatedAt: activeToken?.createdAt || null,
      isRevoked: activeToken ? false : table.qrTokens.length > 0,
      totalTokensGenerated: totalCount,
      recentTokens: table.qrTokens.map((t) => ({
        id: t.id,
        tokenHash: t.tokenHash,
        version: t.version,
        isRevoked: t.isRevoked,
        createdAt: t.createdAt,
      })),
    };
  }

  async getRestaurantTablesWithQr(restaurantId: string) {
    const tables = await this.prisma.restaurantTable.findMany({
      where: { restaurantId },
      include: {
        qrTokens: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { tableNumber: 'asc' },
    });

    return tables.map((tbl) => {
      const latest = tbl.qrTokens[0];
      const isActiveToken = latest && !latest.isRevoked;
      return {
        id: tbl.id,
        tableId: tbl.id,
        restaurantId: tbl.restaurantId,
        tableNumber: tbl.tableNumber,
        seatingCapacity: tbl.seatingCapacity,
        sectionName: tbl.sectionName,
        isActive: tbl.isActive,
        hasActiveToken: !!isActiveToken,
        activeTokenHash: isActiveToken ? latest.tokenHash : null,
        generatedAt: latest?.createdAt || null,
      };
    });
  }
}

