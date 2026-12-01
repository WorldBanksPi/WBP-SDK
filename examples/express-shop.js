/**
 * WorldBanksPi WBP-SDK v1.0.0 - 5-Minute Express Merchant Integration Example
 *
 * Dependencies: npm install express wbp-sdk
 * Env vars: WBP_API_KEY, WBP_WEBHOOK_SECRET, MERCHANT_WALLET_ADDRESS
 *
 * ---
 * WorldBanksPi WBP-SDK v1.0.0 - 5분 완성 Express 가맹점 연동 예제
 *
 * 의존성 설치: npm install express wbp-sdk
 * 필요 환경 변수: WBP_API_KEY, WBP_WEBHOOK_SECRET, MERCHANT_WALLET_ADDRESS
 */

const express = require('express');
const { WbpSdk } = require('wbp-sdk'); // or: import { WbpSdk } from 'wbp-sdk';

const app = express();

const sdk = new WbpSdk({
    apiKey: process.env.WBP_API_KEY,
    environment: process.env.WBP_ENV || 'sandbox' // 'sandbox' or 'production' ('sandbox' 테스트넷 또는 'production' 메인넷)
});

// 1) Create a checkout session when a customer clicks "Pay with Pi / WBP"
// 1) 고객이 "Pi / WBP로 결제하기"를 클릭했을 때 결제 세션(Checkout)을 생성합니다.
app.post('/api/orders/checkout', express.json(), async (req, res) => {
    try {
        const { orderId, amount, assetType = 'pi' } = req.body;
        const result = await sdk.payments.createCheckout({
            orderId,
            amount,
            assetType,
            recipientAddress: process.env.MERCHANT_WALLET_ADDRESS,
            memo: `Order #${orderId}`,
            returnUrl: 'https://your-shop.com/order-complete',
            webhookUrl: 'https://your-shop.com/api/webhooks/wbp',
            metadata: { orderId }
        });

        // Redirect customer to result.checkout.checkoutUrl or render result.checkout.qrData as a QR code
        // 고객을 result.checkout.checkoutUrl로 이동시키거나 result.checkout.qrData를 QR 코드로 표시합니다.
        res.json(result);
    } catch (error) {
        res.status(error.statusCode || 500).json({ error: error.message });
    }
});

// 2) Receive & verify real-time payment completion webhook from WorldBanksPi
// 2) WorldBanksPi로부터 실시간 결제 완료 웹훅을 수신하고 서명을 검증합니다.
app.post('/api/webhooks/wbp', express.raw({ type: 'application/json' }), (req, res) => {
    const signature = req.headers['x-wbp-signature'];
    const isValid = WbpSdk.verifyWebhookSignature(
        req.body,
        signature,
        process.env.WBP_WEBHOOK_SECRET || process.env.WBP_API_KEY
    );

    if (!isValid) {
        return res.status(401).json({ error: 'Invalid WBP webhook signature' });
    }

    const event = JSON.parse(req.body.toString('utf8'));
    if (event.event === 'payment.completed') {
        console.log(`Order ${event.orderId} paid! TxHash: ${event.txHash}`);
        // TODO: Mark order as paid in your database
        // TODO: 가맹점 데이터베이스에서 해당 주문을 결제 완료 상태로 업데이트하세요.
    }

    res.json({ received: true });
});

// 3) Optional: Send WBP reward to customer with idempotency protection (prevents double-spend)
// 3) 선택 사항: 이중 출금 방지 키(idempotencyKey)를 적용해 고객에게 WBP 리워드를 지급합니다.
app.post('/api/rewards/send', express.json(), async (req, res) => {
    try {
        const { userWallet, amount, rewardId } = req.body;
        const result = await sdk.transactions.send({
            recipient: userWallet,
            amount,
            idempotencyKey: `reward_${rewardId}`
        });
        res.json(result);
    } catch (error) {
        res.status(error.statusCode || 500).json({ error: error.message });
    }
});

app.listen(3000, () => {
    console.log('Merchant server listening on http://localhost:3000');
});
