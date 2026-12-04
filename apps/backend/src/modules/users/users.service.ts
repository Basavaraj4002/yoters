import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: true,
        restaurantUsers: {
          include: {
            restaurant: {
              select: {
                id: true,
                name: true,
                slug: true,
                status: true,
                isActive: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User profile not found');
    }

    return {
      id: user.id,
      phone: user.phone,
      email: user.email,
      role: user.role,
      status: user.status,
      phoneVerified: user.phoneVerified,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
      profile: user.profile,
      restaurants: user.restaurantUsers.map((ru) => ({
        restaurantId: ru.restaurantId,
        restaurantName: ru.restaurant.name,
        restaurantSlug: ru.restaurant.slug,
        role: ru.role,
        status: ru.restaurant.status,
      })),
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const updatedProfile = await this.prisma.userProfile.upsert({
      where: { userId },
      create: {
        userId,
        firstName: dto.firstName,
        lastName: dto.lastName,
        avatarUrl: dto.avatarUrl,
      },
      update: {
        firstName: dto.firstName ?? undefined,
        lastName: dto.lastName ?? undefined,
        avatarUrl: dto.avatarUrl ?? undefined,
      },
    });

    return updatedProfile;
  }

  async getSessions(userId: string) {
    return this.prisma.userSession.findMany({
      where: { userId, isRevoked: false, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    const session = await this.prisma.userSession.findUnique({
      where: { id: sessionId },
    });

    if (!session || session.userId !== userId) {
      throw new ForbiddenException('Cannot revoke a session that does not belong to you');
    }

    await this.prisma.userSession.update({
      where: { id: sessionId },
      data: { isRevoked: true },
    });

    return { message: 'Session revoked successfully' };
  }

  async getUserAddresses(userId: string) {
    return this.prisma.address.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addUserAddress(userId: string, data: {
    label?: string;
    addressLine1: string;
    addressLine2?: string;
    landmark?: string;
    city?: string;
    postalCode?: string;
    latitude?: number;
    longitude?: number;
  }) {
    return this.prisma.address.create({
      data: {
        userId,
        label: data.label || 'Home',
        addressLine1: data.addressLine1,
        addressLine2: data.addressLine2,
        landmark: data.landmark,
        city: data.city || 'Bengaluru',
        postalCode: data.postalCode || '560001',
        latitude: data.latitude ?? 12.9716,
        longitude: data.longitude ?? 77.5946,
      },
    });
  }

  async updateUserAddress(
    userId: string,
    addressId: string,
    data: {
      label?: string;
      addressLine1?: string;
      addressLine2?: string;
      landmark?: string;
      city?: string;
      postalCode?: string;
      latitude?: number;
      longitude?: number;
    },
  ) {
    const existing = await this.prisma.address.findUnique({
      where: { id: addressId },
    });
    if (!existing || existing.userId !== userId) {
      throw new NotFoundException('Address not found');
    }

    return this.prisma.address.update({
      where: { id: addressId },
      data: {
        ...(data.label !== undefined ? { label: data.label } : {}),
        ...(data.addressLine1 !== undefined ? { addressLine1: data.addressLine1 } : {}),
        ...(data.addressLine2 !== undefined ? { addressLine2: data.addressLine2 } : {}),
        ...(data.landmark !== undefined ? { landmark: data.landmark } : {}),
        ...(data.city !== undefined ? { city: data.city } : {}),
        ...(data.postalCode !== undefined ? { postalCode: data.postalCode } : {}),
        ...(data.latitude !== undefined ? { latitude: data.latitude } : {}),
        ...(data.longitude !== undefined ? { longitude: data.longitude } : {}),
      },
    });
  }

  async deleteUserAddress(userId: string, addressId: string) {
    const existing = await this.prisma.address.findUnique({
      where: { id: addressId },
    });
    if (!existing || existing.userId !== userId) {
      throw new NotFoundException('Address not found');
    }

    await this.prisma.address.delete({ where: { id: addressId } });
    return { message: 'Address deleted successfully' };
  }
}

