import { InTransitFacetsViewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import { deliveryReadControllerInTransitFacets } from "@/shared/api/generated/endpoints/delivery-read/delivery-read";

import { deliveryKeys } from "./delivery-keys";

export function useInTransitFacets(enabled: boolean) {
  return useQuery({
    enabled,
    queryFn: async ({ signal }) =>
      InTransitFacetsViewSchema.parse(await deliveryReadControllerInTransitFacets({ signal })),
    queryKey: deliveryKeys.inTransit.facets,
  });
}
