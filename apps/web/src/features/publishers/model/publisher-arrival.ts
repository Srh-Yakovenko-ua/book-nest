import { createHeadingArrival } from "@/lib/heading-arrival";

export const publisherArrival = {
  collection: createHeadingArrival(),
  details: createHeadingArrival(),
} as const;
