export interface EndpointRow {
  id: number;
  merchant_id: number;
  url: string;
  description: string | null;
  events: string[];
  secret: string;
  active: boolean;
  created_at: number;
  updated_at: number;
}

export interface DeliveryRow {
  id: number;
  merchant_id: number;
  endpoint_id: number | null;
  url: string;
  secret: string;
  event: string;
  ref_type: string | null;
  ref_id: number | null;
  payload: string;
  state: "pending" | "sent" | "failed";
  attempts: number;
  next_at: number;
  last_status: number | null;
  last_response: string | null;
  last_error: string | null;
  created_at: number;
  delivered_at: number | null;
}
