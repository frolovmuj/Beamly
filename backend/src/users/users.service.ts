import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { CreateUserDto } from './dto/users.dto.js';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async findById(id: number) {
    return this.prisma.db.User.first({ id });
  }

  async findByEmail(email: string) {
    return this.prisma.db.User.first({ email });
  }

  async create(createUserDto: CreateUserDto) {
    return this.prisma.db.User.create(createUserDto);
  }

  async findByGithubId(githubId: string) {
    return this.prisma.db.User.first({
      github_id: githubId,
    });
  }

  async findByTelegramId(telegramId: string) {
    return this.prisma.db.User.first({
      telegram_id: telegramId,
    });
  }

  async findByTelegramUserId(telegramUserId: string) {
    return this.prisma.db.User.first({
      telegram_user_id: telegramUserId,
    });
  }

  async setTelegramId(id: number, telegramId: string) {
    return this.prisma.db.User.where({ id }).update({
      telegram_id: telegramId,
    });
  }

  async setTelegramUserId(id: number, telegramUserId: string) {
    return this.prisma.db.User.where({ id }).update({
      telegram_user_id: telegramUserId,
    });
  }

  // Sequential writes keep the merge retry-safe: meetings are moved before the
  // duplicate is deleted, and linking the canonical account can be repeated.
  async mergeTelegramAccounts(
    canonicalId: number,
    duplicateId: number,
    telegramUserId: string,
  ) {
    await this.prisma.db.Meeting.where({ hostId: duplicateId }).update({
      hostId: canonicalId,
    });
    await this.prisma.db.User.where({ id: duplicateId }).delete();
    return this.prisma.db.User.where({ id: canonicalId }).update({
      telegram_user_id: telegramUserId,
    });
  }
}
