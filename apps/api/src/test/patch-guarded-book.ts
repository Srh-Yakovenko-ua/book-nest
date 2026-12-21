import type { INestApplication } from "@nestjs/common";

import request from "supertest";

type PatchGuardedBookInput = {
  accessToken: string;
  app: INestApplication;
  body: Record<string, unknown>;
  bookId: string;
};

export async function patchGuardedBook({
  accessToken,
  app,
  body,
  bookId,
}: PatchGuardedBookInput): Promise<request.Response> {
  const authorization = `Bearer ${accessToken}`;
  const details = await request(app.getHttpServer())
    .get(`/api/books/${bookId}`)
    .set("Authorization", authorization);
  const { editGuard } = details.body;

  return request(app.getHttpServer())
    .patch(`/api/books/${bookId}`)
    .set("Authorization", authorization)
    .send(editGuard === undefined ? body : { ...body, expectedEdit: editGuard });
}
