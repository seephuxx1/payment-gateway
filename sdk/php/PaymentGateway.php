<?php

class GatewayError extends RuntimeException
{
    public int $status;
    public ?array $body;

    public function __construct(int $status, ?array $body)
    {
        parent::__construct($body['error'] ?? "HTTP $status");
        $this->status = $status;
        $this->body = $body;
    }
}

class PaymentGateway
{
    private string $baseUrl;
    private string $apiKey;
    public Sandbox $sandbox;

    public function __construct(string $baseUrl, string $apiKey)
    {
        $this->baseUrl = rtrim($baseUrl, '/');
        $this->apiKey = $apiKey;
        $this->sandbox = new Sandbox($this);
    }

    public function isTestKey(): bool
    {
        return str_starts_with($this->apiKey, 'pgk_test_');
    }

    public function request(string $method, string $path, ?array $body = null): array
    {
        $ch = curl_init($this->baseUrl . $path);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 15,
            CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $this->apiKey, 'Content-Type: application/json'],
        ]);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode(array_filter($body, fn ($v) => $v !== null)));
        }
        $raw = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $json = is_string($raw) ? json_decode($raw, true) : null;
        if ($status < 200 || $status >= 300) {
            throw new GatewayError($status, is_array($json) ? $json : null);
        }
        return $json ?? [];
    }

    public function createUser(string $firstName, string $lastName, string $bank, string $accountNo): array
    {
        return $this->request('POST', '/api/users', compact('firstName', 'lastName', 'bank', 'accountNo'));
    }

    public function getUser(int $id): array
    {
        return $this->request('GET', "/api/users/$id");
    }

    public function findUser(string $bank, string $accountNo): array
    {
        return $this->request('GET', '/api/users?' . http_build_query(['bank' => $bank, 'accountNo' => $accountNo]));
    }

    public function createDeposit(int $userId, int $amountBaht, ?string $externalRef = null, ?string $callbackUrl = null, ?string $returnUrl = null, ?int $receiverId = null): array
    {
        return $this->request('POST', '/api/deposits', compact('userId', 'amountBaht', 'externalRef', 'callbackUrl', 'returnUrl', 'receiverId'));
    }

    public function getDeposit(int $id): array
    {
        return $this->request('GET', "/api/deposits/$id");
    }

    public function getDepositByRef(string $externalRef): array
    {
        return $this->request('GET', '/api/deposits?' . http_build_query(['externalRef' => $externalRef]));
    }

    public function cancelDeposit(int $id): array
    {
        return $this->request('POST', "/api/deposits/$id/cancel");
    }

    public function createWithdrawal(int $userId, int $amountBaht, ?string $externalRef = null): array
    {
        return $this->request('POST', '/api/withdrawals', compact('userId', 'amountBaht', 'externalRef'));
    }

    public function getWithdrawal(int $id): array
    {
        return $this->request('GET', "/api/withdrawals/$id");
    }

    public function cancelWithdrawal(int $id): array
    {
        return $this->request('POST', "/api/withdrawals/$id/cancel");
    }
}

/** Only works with a test key (pgk_test_...): pretends money moved so you can try the whole flow. */
class Sandbox
{
    public function __construct(private PaymentGateway $gateway)
    {
    }

    public function payDeposit(int $id): array
    {
        return $this->gateway->request('POST', "/api/sandbox/deposits/$id/pay");
    }

    public function creditUser(int $id, float $amountBaht): array
    {
        return $this->gateway->request('POST', "/api/sandbox/users/$id/credit", ['amountBaht' => $amountBaht]);
    }

    public function approveWithdrawal(int $id): array
    {
        return $this->gateway->request('POST', "/api/sandbox/withdrawals/$id/approve");
    }

    public function payWithdrawal(int $id): array
    {
        return $this->gateway->request('POST', "/api/sandbox/withdrawals/$id/pay");
    }

    public function rejectWithdrawal(int $id, ?string $reason = null): array
    {
        return $this->gateway->request('POST', "/api/sandbox/withdrawals/$id/reject", ['reason' => $reason]);
    }
}

/**
 * Pass the raw request body, the x-signature header and the endpoint's secret.
 * Returns the parsed event, or null when the signature does not match.
 */
function verify_webhook(string $rawBody, ?string $signature, string $secret): ?array
{
    if (!$signature) {
        return null;
    }
    $expected = hash_hmac('sha256', $rawBody, $secret);
    return hash_equals($expected, $signature) ? json_decode($rawBody, true) : null;
}
