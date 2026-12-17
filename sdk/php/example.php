<?php
require __DIR__ . '/PaymentGateway.php';

$gateway = new PaymentGateway(getenv('GATEWAY_URL') ?: 'http://localhost:3000', getenv('GATEWAY_TEST_KEY'));

$user = $gateway->createUser('สมชาย', 'ใจดี', 'KTB', (string) random_int(1000000000, 9999999999));
$deposit = $gateway->createDeposit($user['id'], 100, uniqid('ORDER-'));
echo "โอนมาที่ " . json_encode($deposit['payTo'], JSON_UNESCAPED_UNICODE) . " ยอด " . $deposit['payAmount'] . "\n";

if ($gateway->isTestKey()) {
    $gateway->sandbox->payDeposit($deposit['id']);
    echo 'สถานะ: ' . $gateway->getDeposit($deposit['id'])['status'] . "\n";
}
