export type ShippingAddress = {
  recipientName: string;
  phoneNumber: string;
  address: string;
};

export type ShipmentItem = {
  skuId: string;
  quantity: number;
  name: string;
  price: number;
  weight?: number;
  length?: number;
  width?: number;
  height?: number;
};

export type SubOrderItemSummary = {
  orderItemId?: string;
  productId: string;
  skuId: string;
  productName: string;
  skuCode?: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type Shipment = {
  id: string;
  orderId: string;
  subOrderNo?: string | null;
  warehouseId: string;
  carrierId: string;
  trackingNumber: string | null;
  status: string;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  buyerId?: string | null;
  toProvinceName?: string | null;
  toDistrictId?: number | null;
  toWardCode?: string | null;
  shippingFee?: number;
  codAmount?: number;
  insuranceValue?: number;
  ghnOrderCode?: string | null;
};

/** One sub-order (one shop's part of an order) as listed by Commerce `GET /api/v1/shipments/order/{orderId}`. */
export type SubOrderShipment = {
  subOrderId: string;
  subOrderNo: string;
  sellerId: string;
  shopName: string;
  status: string;
  carrierCode: string | null;
  trackingCode: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  labelPrintUrl: string | null;
  items?: SubOrderItemSummary[] | null;
};

export type OrderShipmentTracking = {
  orderId: string;
  orderNo: string;
  shipments: SubOrderShipment[];
};

export type TimelineEvent = {
  status: string;
  title: string;
  description: string;
  occurredAt: string;
  location: string | null;
};

/** Commerce `GET /api/v1/sub-orders/{id}/shipments/timeline`. */
export type ShipmentTimeline = {
  subOrderId: string;
  subOrderNo: string;
  orderId: string;
  carrierCode: string | null;
  carrierName: string | null;
  trackingCode: string | null;
  labelPrintUrl: string | null;
  currentStatus: string;
  estimatedDeliveryAt: string | null;
  timeline: TimelineEvent[];
  items?: SubOrderItemSummary[] | null;
};

export type ShipmentEvent = {
  id: string;
  carrierStatus: string | null;
  status: string;
  description: string | null;
  occurredAt: string;
  reasonCode: string | null;
  reason: string | null;
  shipperName: string | null;
  shipperPhone: string | null;
  podUrl: string | null;
  warehouseName: string | null;
};

/** Fulfillment shipment as returned by `GET /api/v1/shipments/tracking/{code}`, with the carrier's events and items. */
export type ShipmentDetail = Shipment & {
  estimatedDeliveryAt: string | null;
  deliveredAt: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  items?: ShipmentItem[] | null;
  events: ShipmentEvent[] | null;
};

export type SimulateShipperStatusParams = {
  trackingNumber: string;
  status: string;
  description?: string;
  shipperName?: string;
  shipperPhone?: string;
  reasonCode?: string;
  reason?: string;
  podUrl?: string;
  force?: boolean;
  strategy?: "SystemFirst" | string;
};

export type GhnSyncAttemptResult = {
  attempted: boolean;
  success: boolean;
  message?: string | null;
  ghnStatus?: string | null;
};

export type SimulateShipperStatusResult = {
  shipmentId?: string;
  trackingNumber: string;
  orderId?: string;
  previousStatus: string;
  currentStatus: string;
  newStatus?: string;
  commerceStatusNotified?: string | null;
  isSuccess: boolean;
  message: string;
  ghnSync?: GhnSyncAttemptResult | null;
};

export type CarrierLiveStatus = {
  isAvailable: boolean;
  orderCode: string | null;
  rawStatus: string | null;
  mappedStatus: string | null;
  description: string | null;
  updatedAt: string | null;
  errorMessage?: string | null;
};

export type ShipmentStatusOverview = {
  shipmentId: string;
  orderId: string;
  subOrderNo?: string | null;
  trackingNumber?: string | null;
  ghnOrderCode?: string | null;
  systemShipmentStatus: string;
  expectedSubOrderStatus: string;
  systemUpdatedAt: string;
  carrierStatus: CarrierLiveStatus;
  isSynchronized: boolean;
  syncMessage: string;
};

export type SwitchCarrierStatusParams = {
  trackingNumber: string;
  status: string;
  reasonCode?: string;
  reason?: string;
  note?: string;
};

export type SwitchCarrierStatusResult = {
  trackingNumber: string;
  orderId: string;
  previousStatus: string;
  currentStatus: string;
  ghnStatus: string;
  commerceStatusNotified?: string | null;
  isSuccess: boolean;
  message: string;
};

export type ShipmentFilterQuery = {
  page?: number;
  pageSize?: number;
  trackingNumber?: string;
  search?: string;
  status?: string;
  orderId?: string;
  sortBy?: "createdAt" | "updatedAt";
  sortOrder?: "asc" | "desc";
};

export type PagedShipments = {
  items: ShipmentDetail[];
  pagination: {
    pageIndex: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
    hasPreviousPage: boolean;
    hasNextPage: boolean;
  };
};
