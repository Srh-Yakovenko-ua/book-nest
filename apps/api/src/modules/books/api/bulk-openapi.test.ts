import "reflect-metadata";

import type { BulkStatusPreview } from "@app/shared";
import type { OpenAPIObject } from "@nestjs/swagger";

import { Controller, type INestApplication, Post } from "@nestjs/common";
import { ApiBody, ApiOkResponse } from "@nestjs/swagger";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildOpenApiDocument } from "../../../core/openapi.js";
import { BulkStatusPreviewInputDto } from "./input-dto/bulk-status-preview.input-dto.js";
import { BulkStatusPreviewDto } from "./view-dto/bulk-status-preview.view-dto.js";

@Controller("api/status-preview-probe")
class ProbeController {
  @ApiBody({ type: BulkStatusPreviewInputDto })
  @ApiOkResponse({ type: BulkStatusPreviewDto })
  @Post()
  probe(): BulkStatusPreview {
    return { items: [] };
  }
}

let app: INestApplication;
let openApiDocument: OpenAPIObject;

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ controllers: [ProbeController] }).compile();
  app = moduleRef.createNestApplication();
  await app.init();
  openApiDocument = buildOpenApiDocument(app);
});

afterAll(async () => {
  await app.close();
});

describe("bulk status preview in the OpenAPI document", () => {
  it("points the request body at the named input schema", () => {
    expect(openApiDocument.paths["/api/status-preview-probe"]?.post?.requestBody).toMatchObject({
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/BulkStatusPreviewInputDto" },
        },
      },
    });
  });

  it("describes the input as a union of the reading and ownership kinds", () => {
    expect(openApiDocument.components?.schemas?.BulkStatusPreviewInputDto).toMatchObject({
      oneOf: [
        {
          properties: { kind: { enum: ["reading"], type: "string" } },
          required: ["bookIds", "kind", "target"],
          type: "object",
        },
        {
          properties: {
            expectedSource: { enum: ["none"], type: "string" },
            kind: { enum: ["ownership"], type: "string" },
          },
          required: ["bookIds", "kind", "target"],
          type: "object",
        },
      ],
    });
  });
});
