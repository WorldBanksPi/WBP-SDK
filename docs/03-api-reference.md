# 3. API Reference (WBP SDK v1.0.0)

---

### `sdk.wallets.getBalance(piAddress)`
Retrieves the WBP balance for a 56-character Pi/Stellar address (`G...`).

### `sdk.wallets.getBalances(piAddress)`
Retrieves both Pi and WBP balances plus on-chain activation status (`exists`).

### `sdk.payments.createCheckout(params)`
Creates a 30-minute hosted checkout session (`chk_...`) and returns `checkoutUrl` & `qrData`.
- `orderId` (`string`, optional)
- `amount` (`string | number`, required, > 0)
- `assetType` (`'pi' | 'wbp'`, default `'wbp'`)
- `recipientAddress` (`string`, 56-char `G...`)
- `memo` (`string`, optional, max 28 bytes)
- `returnUrl` (`string`, optional, `https://` or `http://localhost`)
- `webhookUrl` (`string`, optional, `https://` or `http://localhost`)
- `metadata` (`object`, optional)

### `sdk.payments.getCheckout(checkoutId)`
Queries the current status (`pending` | `completed` | `expired`), `paymentId`, and `txHash` of a checkout session.

### `sdk.payments.get(paymentId)`
Verifies a non-custodial WBP Payment (`wbp_...`) status and on-chain `txHash`.

### `sdk.transactions.send({ recipient, amount, idempotencyKey })`
Transfers WBP tokens (App-to-User). Supplying `idempotencyKey` guarantees at-most-once execution even on network retries.

### `WbpSdk.verifyWebhookSignature(rawBody, signatureHeader, webhookSecret)`
Verifies the `X-WBP-Signature` (`sha256=...`) header on incoming `payment.completed` webhooks using `crypto.timingSafeEqual`.

------------------------------


# 3. API 레퍼런스 (WBP SDK v1.0.0)

---

### `sdk.wallets.getBalance(piAddress)`
56자리 파이/스텔라 공개 지갑 주소(`G...`)의 WBP 잔액을 조회합니다.

### `sdk.wallets.getBalances(piAddress)`
특정 지갑 주소의 Pi 및 WBP 통합 잔액과 온체인 지갑 활성화 여부(`exists`)를 한 번에 조회합니다.

### `sdk.payments.createCheckout(params)`
30분간 유효한 호스팅 결제 세션(`chk_...`)을 생성하고 `checkoutUrl` 및 `qrData`를 반환합니다.
- `orderId` (`string`, 선택): 가맹점 주문 번호
- `amount` (`string | number`, 필수, 0보다 큰 값): 결제 금액
- `assetType` (`'pi' | 'wbp'`, 기본값 `'wbp'`): 결제 자산 종류
- `recipientAddress` (`string`, 56자리 `G...` 주소): 결제 대금을 수령할 지갑 주소
- `memo` (`string`, 선택, 최대 28바이트): 온체인 트랜잭션 메모
- `returnUrl` (`string`, 선택, `https://` 또는 `http://localhost`): 결제 완료 후 고객이 돌아갈 URL
- `webhookUrl` (`string`, 선택, `https://` 또는 `http://localhost`): 결제 완료 이벤트를 수신할 서버 웹훅 URL
- `metadata` (`object`, 선택): 가맹점 커스텀 메타데이터 객체

### `sdk.payments.getCheckout(checkoutId)`
결제 세션의 현재 상태(`pending` | `completed` | `expired`), `paymentId`, 그리고 온체인 `txHash`를 조회합니다.

### `sdk.payments.get(paymentId)`
비수탁형 WBP 결제 건(`wbp_...`)의 상태 및 온체인 `txHash`를 검증합니다.

### `sdk.transactions.send({ recipient, amount, idempotencyKey })`
사용자에게 WBP 토큰을 전송합니다(App-to-User). `idempotencyKey`를 전달하면 네트워크 재시도 상황에서도 중복 출금 없이 최대 1회만 실행되도록 보장합니다.

### `WbpSdk.verifyWebhookSignature(rawBody, signatureHeader, webhookSecret)`
수신된 `payment.completed` 웹훅 요청의 `X-WBP-Signature` (`sha256=...`) 헤더를 `crypto.timingSafeEqual`로 상수 시간 비교하여 서명의 위조 여부를 검증합니다.

------------------------------
