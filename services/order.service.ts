import { fetchFromAPI } from "@/lib/api-client";
import type { CreateOrderRequest, OrderForShipment, OrderResponse } from "@/types/order";

export const orderService = {
  create: (request: CreateOrderRequest) =>
    fetchFromAPI<OrderResponse>("/api/v1/orders", {
      method: "POST",
      body: JSON.stringify(request),
    }),

  listForShipment: () =>
    fetchFromAPI<OrderForShipment[]>("/api/v1/orders/manage"),

  confirmManualPayment: (orderId: string) =>
    fetchFromAPI<OrderResponse>(`/api/v1/orders/${encodeURIComponent(orderId)}/confirm-manual-payment`, {
      method: "POST",
    }),
};
