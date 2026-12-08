import { randomToken } from "@/shared/security/crypto";
import { query } from "@/shared/db";
import { ALL_WEBHOOK_EVENTS } from "../constants/events";
import type { EndpointRow } from "../models/webhook.model";

const newEndpointSecret = () => `whsec_${randomToken(24)}`;

function cleanEvents(events: string[]): string[] {
  return [...new Set(events.filter((event) => ALL_WEBHOOK_EVENTS.includes(event)))];
}

export async function listEndpoints(merchantId: number): Promise<EndpointRow[]> {
  const { rows } = await query<EndpointRow>("SELECT * FROM webhook_endpoints WHERE merchant_id = $1 ORDER BY id", [
    merchantId,
  ]);
  return rows;
}

export async function getEndpoint(merchantId: number, id: number): Promise<EndpointRow | undefined> {
  const { rows } = await query<EndpointRow>("SELECT * FROM webhook_endpoints WHERE merchant_id = $1 AND id = $2", [
    merchantId,
    id,
  ]);
  return rows[0];
}

export async function createEndpoint(
  merchantId: number,
  input: { url: string; description: string | null; events: string[] },
): Promise<EndpointRow> {
  const { rows } = await query<EndpointRow>(
    `INSERT INTO webhook_endpoints (merchant_id, url, description, events, secret, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING *`,
    [merchantId, input.url, input.description, cleanEvents(input.events), newEndpointSecret(), Date.now()],
  );
  return rows[0];
}

export async function updateEndpoint(
  merchantId: number,
  id: number,
  input: { url: string; description: string | null; events: string[] },
): Promise<boolean> {
  const result = await query(
    `UPDATE webhook_endpoints SET url = $3, description = $4, events = $5, updated_at = $6
     WHERE merchant_id = $1 AND id = $2`,
    [merchantId, id, input.url, input.description, cleanEvents(input.events), Date.now()],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function setEndpointActive(merchantId: number, id: number, active: boolean): Promise<boolean> {
  const result = await query(
    "UPDATE webhook_endpoints SET active = $3, updated_at = $4 WHERE merchant_id = $1 AND id = $2",
    [merchantId, id, active, Date.now()],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function rotateEndpointSecret(merchantId: number, id: number): Promise<boolean> {
  const result = await query(
    "UPDATE webhook_endpoints SET secret = $3, updated_at = $4 WHERE merchant_id = $1 AND id = $2",
    [merchantId, id, newEndpointSecret(), Date.now()],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function deleteEndpoint(merchantId: number, id: number): Promise<boolean> {
  const result = await query("DELETE FROM webhook_endpoints WHERE merchant_id = $1 AND id = $2", [merchantId, id]);
  return (result.rowCount ?? 0) > 0;
}
