import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateKeywordDto } from './dto/create-keyword.dto';

@Injectable()
export class KeywordsService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateKeywordDto) {
    const existing = await this.prisma.keyword.findUnique({ where: { name: dto.name } });
    if (existing) throw new ConflictException(`키워드 '${dto.name}'이(가) 이미 존재합니다.`);
    return this.prisma.keyword.create({ data: { name: dto.name } });
  }

  findAll() {
    return this.prisma.keyword.findMany({ orderBy: { createdAt: 'desc' } });
  }

  findActive() {
    return this.prisma.keyword.findMany({ where: { active: true }, orderBy: { name: 'asc' } });
  }

  async toggleActive(id: number) {
    const keyword = await this.prisma.keyword.findUnique({ where: { id } });
    if (!keyword) throw new NotFoundException('키워드를 찾을 수 없습니다.');
    return this.prisma.keyword.update({ where: { id }, data: { active: !keyword.active } });
  }

  async remove(id: number) {
    const keyword = await this.prisma.keyword.findUnique({ where: { id } });
    if (!keyword) throw new NotFoundException('키워드를 찾을 수 없습니다.');
    return this.prisma.keyword.delete({ where: { id } });
  }
}
