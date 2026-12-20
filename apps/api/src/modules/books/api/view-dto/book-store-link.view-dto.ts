import {
  AddedBookStoreLinkViewSchema,
  BookStoreLinksViewSchema,
  BookStoreLinkViewSchema,
  DeletedBookStoreLinkViewSchema,
} from "@app/shared";
import { createZodDto } from "nestjs-zod";

export class AddedBookStoreLinkViewDto extends createZodDto(AddedBookStoreLinkViewSchema) {}

export class BookStoreLinksViewDto extends createZodDto(BookStoreLinksViewSchema) {}

export class BookStoreLinkViewDto extends createZodDto(BookStoreLinkViewSchema) {}

export class DeletedBookStoreLinkViewDto extends createZodDto(DeletedBookStoreLinkViewSchema) {}
