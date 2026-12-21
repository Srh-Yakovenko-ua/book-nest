import type { Nullable } from "@app/shared";

import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { MediaAssetModel } from "../../../generated/prisma/models.js";

import { PrismaService } from "../../../core/database/prisma.service.js";

export type MediaOwnerRef = {
  id: string;
  userId: string;
};

@Injectable()
export class MediaRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.MediaAssetUncheckedCreateInput): Promise<MediaAssetModel> {
    return this.prisma.mediaAsset.create({ data });
  }

  async deleteOwned({ id, userId }: MediaOwnerRef): Promise<number> {
    const result = await this.prisma.mediaAsset.deleteMany({ where: { id, userId } });
    return result.count;
  }

  findIdsWithoutThumbnail({
    afterId,
    take,
  }: {
    afterId: Nullable<string>;
    take: number;
  }): Promise<{ id: string; userId: string }[]> {
    return this.prisma.mediaAsset.findMany({
      orderBy: { id: "asc" },
      select: { id: true, userId: true },
      take,
      where: {
        thumbGeneratedAt: null,
        ...(afterId === null ? {} : { id: { gt: afterId } }),
      },
    });
  }

  findOwnedById(
    { id, userId }: MediaOwnerRef,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<MediaAssetModel>> {
    return client.mediaAsset.findFirst({ where: { id, userId } });
  }

  async markThumbGenerated({ id, now }: { id: string; now: Date }): Promise<boolean> {
    const result = await this.prisma.mediaAsset.updateMany({
      data: { thumbGeneratedAt: now },
      where: { id },
    });
    return result.count > 0;
  }
}
