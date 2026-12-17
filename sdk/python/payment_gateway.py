import hashlib
import hmac
import json
import urllib.error
import urllib.parse
import urllib.request


class GatewayError(Exception):
    def __init__(self, status, body):
        super().__init__((body or {}).get("error", f"HTTP {status}"))
        self.status = status
        self.body = body


class PaymentGateway:
    def __init__(self, base_url, api_key, timeout=15):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.timeout = timeout
        self.sandbox = Sandbox(self)

    @property
    def is_test_key(self):
        return self.api_key.startswith("pgk_test_")

    def request(self, method, path, body=None):
        data = None if body is None else json.dumps({k: v for k, v in body.items() if v is not None}).encode()
        req = urllib.request.Request(
            self.base_url + path,
            data=data,
            method=method,
            headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as res:
                return json.loads(res.read().decode())
        except urllib.error.HTTPError as error:
            try:
                payload = json.loads(error.read().decode())
            except ValueError:
                payload = None
            raise GatewayError(error.code, payload) from None

    def create_user(self, first_name, last_name, bank, account_no):
        return self.request(
            "POST", "/api/users",
            {"firstName": first_name, "lastName": last_name, "bank": bank, "accountNo": account_no},
        )

    def get_user(self, user_id):
        return self.request("GET", f"/api/users/{user_id}")

    def find_user(self, bank, account_no):
        query = urllib.parse.urlencode({"bank": bank, "accountNo": account_no})
        return self.request("GET", f"/api/users?{query}")

    def create_deposit(self, user_id, amount_baht, external_ref=None, callback_url=None, return_url=None, receiver_id=None):
        return self.request(
            "POST", "/api/deposits",
            {"userId": user_id, "amountBaht": amount_baht, "externalRef": external_ref,
             "callbackUrl": callback_url, "returnUrl": return_url, "receiverId": receiver_id},
        )

    def get_deposit(self, deposit_id):
        return self.request("GET", f"/api/deposits/{deposit_id}")

    def get_deposit_by_ref(self, external_ref):
        return self.request("GET", "/api/deposits?" + urllib.parse.urlencode({"externalRef": external_ref}))

    def cancel_deposit(self, deposit_id):
        return self.request("POST", f"/api/deposits/{deposit_id}/cancel")

    def create_withdrawal(self, user_id, amount_baht, external_ref=None):
        return self.request(
            "POST", "/api/withdrawals",
            {"userId": user_id, "amountBaht": amount_baht, "externalRef": external_ref},
        )

    def get_withdrawal(self, withdrawal_id):
        return self.request("GET", f"/api/withdrawals/{withdrawal_id}")

    def cancel_withdrawal(self, withdrawal_id):
        return self.request("POST", f"/api/withdrawals/{withdrawal_id}/cancel")


class Sandbox:
    """Only works with a test key (pgk_test_...): pretends money moved so you can try the whole flow."""

    def __init__(self, gateway):
        self.gateway = gateway

    def pay_deposit(self, deposit_id):
        return self.gateway.request("POST", f"/api/sandbox/deposits/{deposit_id}/pay")

    def credit_user(self, user_id, amount_baht):
        return self.gateway.request("POST", f"/api/sandbox/users/{user_id}/credit", {"amountBaht": amount_baht})

    def approve_withdrawal(self, withdrawal_id):
        return self.gateway.request("POST", f"/api/sandbox/withdrawals/{withdrawal_id}/approve")

    def pay_withdrawal(self, withdrawal_id):
        return self.gateway.request("POST", f"/api/sandbox/withdrawals/{withdrawal_id}/pay")

    def reject_withdrawal(self, withdrawal_id, reason=None):
        return self.gateway.request("POST", f"/api/sandbox/withdrawals/{withdrawal_id}/reject", {"reason": reason})


def verify_webhook(raw_body, signature, secret):
    """Pass the raw request body (bytes), the x-signature header and the endpoint's secret.
    Returns the parsed event, or None when the signature does not match."""
    if not signature:
        return None
    expected = hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, signature):
        return None
    return json.loads(raw_body)
