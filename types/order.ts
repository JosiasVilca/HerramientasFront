export interface CreateOrderRequest {
  items: Array<{ productId: string; quantity: number }>;
  customerPhone: string;
  shippingAddress: string;
  shippingCity: string;
  notes?: string;
}

export interface OrderResponse {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  total: number;
  createdAt: string;
}

export interface OrderForShipment {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  total: number;
  customerFullName: string;
  customerPhone: string;
  shippingAddress: string;
  shippingCity: string;
  createdAt: string;
}
