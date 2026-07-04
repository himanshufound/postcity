import { env } from "../env";

export interface GelatoShippingAddress {
  firstName: string;
  lastName: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state?: string;
  postCode: string;
  country: string;
  email: string;
  phone?: string;
}

export interface CreateGelatoOrderInput {
  orderReferenceId: string;
  customerReferenceId: string;
  currency: string;
  productUid: string;
  fileUrl: string;
  quantity: number;
  shippingAddress: GelatoShippingAddress;
}

export interface GelatoOrderResult {
  id: string;
  orderReferenceId: string;
  fulfillmentStatus?: string;
  raw: unknown;
}

/**
 * Submits a print order to Gelato (Order API v4).
 * Docs: https://dashboard.gelato.com/docs/orders/v4/create/
 */
export async function createGelatoOrder(
  input: CreateGelatoOrderInput,
): Promise<GelatoOrderResult> {
  if (!env.gelatoApiKey) {
    throw new Error("Gelato is not configured (GELATO_API_KEY).");
  }

  const body: Record<string, unknown> = {
    orderType: env.gelatoOrderType, // "order" (live) or "draft"
    orderReferenceId: input.orderReferenceId,
    customerReferenceId: input.customerReferenceId,
    currency: input.currency,
    items: [
      {
        itemReferenceId: `${input.orderReferenceId}-1`,
        productUid: input.productUid,
        files: [{ type: "default", url: input.fileUrl }],
        quantity: input.quantity,
      },
    ],
    shippingAddress: input.shippingAddress,
  };
  if (env.gelatoShipmentMethodUid) {
    body.shipmentMethodUid = env.gelatoShipmentMethodUid;
  }

  const res = await fetch(env.gelatoOrderUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": env.gelatoApiKey,
    },
    body: JSON.stringify(body),
  });

  const text = await res.text();
  let data: any;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const msg =
      data?.message || data?.error || text || `Gelato returned ${res.status}`;
    throw new Error(`Gelato order failed (${res.status}): ${msg}`);
  }

  return {
    id: String(data.id ?? ""),
    orderReferenceId: String(data.orderReferenceId ?? input.orderReferenceId),
    fulfillmentStatus: data.fulfillmentStatus,
    raw: data,
  };
}

/** Splits a single display name into first/last for Gelato's required fields. */
export function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "Customer", lastName: "-" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "-" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}
