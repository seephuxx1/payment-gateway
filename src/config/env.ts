function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export const env = {
  get databaseUrl(): string {
    return required("DATABASE_URL");
  },
  get hasDatabaseUrl(): boolean {
    return Boolean(process.env.DATABASE_URL);
  },
  get sessionSecret(): string {
    return required("SESSION_SECRET");
  },
  get dataEncryptionKey(): string | undefined {
    return process.env.DATA_ENCRYPTION_KEY;
  },
  get adminPassword(): string | undefined {
    return process.env.ADMIN_PASSWORD;
  },
  get backendApiKey(): string | undefined {
    return process.env.BACKEND_API_KEY;
  },
  get bankWebhookSecret(): string | undefined {
    return process.env.BANK_WEBHOOK_SECRET;
  },
  get lineGatewayUrl(): string | undefined {
    return process.env.LINE_GATEWAY_URL;
  },
  get linePollerEnabled(): boolean {
    return process.env.LINE_POLLER !== "off";
  },
  get isProduction(): boolean {
    return process.env.NODE_ENV === "production";
  },
};
