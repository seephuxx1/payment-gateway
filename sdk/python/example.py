import os
import random
import uuid

from payment_gateway import PaymentGateway

gateway = PaymentGateway(os.environ.get("GATEWAY_URL", "http://localhost:3000"), os.environ["GATEWAY_TEST_KEY"])

user = gateway.create_user("สมชาย", "ใจดี", "KTB", str(random.randint(10**9, 10**10 - 1)))
deposit = gateway.create_deposit(user["id"], 100, external_ref=f"ORDER-{uuid.uuid4().hex[:8]}")
print("โอนมาที่", deposit["payTo"], "ยอด", deposit["payAmount"])

if gateway.is_test_key:
    gateway.sandbox.pay_deposit(deposit["id"])
    print("สถานะ:", gateway.get_deposit(deposit["id"])["status"])
