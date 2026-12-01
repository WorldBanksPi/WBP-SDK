// File: src/index.js (WBP-SDK v1.0.0)
// 파일명: src/index.js (WBP-SDK v1.0.0)

const crypto = require('crypto');
const axios = require('axios');

const ENVIRONMENTS = {
    sandbox: 'https://worldbankspidev.netlify.app/sdk/v1',
    production: 'https://worldbankspi.netlify.app/sdk/v1'
};

const PI_PUBLIC_KEY_REGEX = /^G[A-Z2-7]{55}$/;
const PAYMENT_ID_REGEX = /^wbp_[a-f0-9]{16,32}$/;
const CHECKOUT_ID_REGEX = /^chk_[a-f0-9]{16,32}$/;

function assertValidPiAddress(piAddress) {
    if (typeof piAddress !== 'string' || !PI_PUBLIC_KEY_REGEX.test(piAddress.trim())) {
        throw new Error('A valid Pi/Stellar public wallet address (56 characters starting with G) is required.');
    }
    return piAddress.trim();
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Verifies the authenticity of an incoming WorldBanksPi webhook (X-WBP-Signature) on your merchant server.
 * 가맹점 서버에서 WorldBanksPi 웹훅(X-WBP-Signature)의 위조 여부를 검증합니다.
 * @param {string|Buffer} rawBody - Raw HTTP request body string or Buffer / 원문 HTTP 요청 본문 문자열 또는 Buffer
 * @param {string} signatureHeader - Request header 'x-wbp-signature' ('sha256=...') / 요청 헤더 'x-wbp-signature' ('sha256=...')
 * @param {string} webhookSecret - Merchant webhook secret (or partner API key) / 가맹점 웹훅 시크릿 (또는 파트너 API 키)
 * @returns {boolean}
 */
function verifyWebhookSignature(rawBody, signatureHeader, webhookSecret) {
    if (!rawBody || !signatureHeader || !webhookSecret) return false;
    const expected = 'sha256=' + crypto
        .createHmac('sha256', String(webhookSecret))
        .update(Buffer.isBuffer(rawBody) ? rawBody : String(rawBody), 'utf8')
        .digest('hex');

    const a = Buffer.from(String(signatureHeader).trim(), 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

/**
 * Official SDK class for integrating with the WorldBanksPi platform (v1.0.0).
 * WorldBanksPi 플랫폼과 연동하기 위한 공식 SDK 클래스입니다 (v1.0.0).
 */
class WbpSdk {
    /**
     * @param {object} config
     * @param {string} config.apiKey - Partner unique API key / 파트너 고유 API 키
     * @param {('sandbox'|'production')} [config.environment='production']
     * @param {string} [config.baseUrl] - Custom API base URL (optional) / 커스텀 API URL (선택)
     * @param {number} [config.timeout=15000] - Request timeout in ms / 요청 타임아웃(ms)
     * @param {number} [config.maxRetries=2] - Max automatic retries for transient GET errors / GET 조회 요청 일시 오류 시 자동 재시도 횟수
     */
    constructor(config) {
        if (!config || !config.apiKey || typeof config.apiKey !== 'string') {
            throw new Error('An API key is required to initialize the WbpSdk.');
        }

        const env = config.environment || 'production';
        if (!ENVIRONMENTS[env]) {
            throw new Error(`Invalid environment value: '${env}'. Use 'sandbox' or 'production'.`);
        }

        this.apiKey = config.apiKey.trim();
        this.environment = env;
        this.isSandbox = env === 'sandbox';
        this.maxRetries = typeof config.maxRetries === 'number' && config.maxRetries >= 0 ? config.maxRetries : 2;
        this.baseUrl = (config.baseUrl && typeof config.baseUrl === 'string')
            ? config.baseUrl.replace(/\/+$/, '')
            : ENVIRONMENTS[env];

        this.client = axios.create({
            baseURL: this.baseUrl,
            timeout: typeof config.timeout === 'number' && config.timeout > 0 ? config.timeout : 15000,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${this.apiKey}`
            }
        });

        this.wallets = {
            /**
             * Retrieves the WBP balance for a specific user.
             * 특정 사용자의 WBP 단일 잔액을 조회합니다.
             */
            getBalance: async (piAddress) => {
                const addr = assertValidPiAddress(piAddress);
                return this._getWithRetry(`/wallets/${addr}/balance`, { isSandbox: this.isSandbox });
            },

            /**
             * Retrieves both Pi and WBP balances and on-chain wallet activation status for a specific user.
             * 특정 사용자의 Pi 및 WBP 통합 잔액과 지갑 개통 여부를 조회합니다.
             */
            getBalances: async (piAddress) => {
                const addr = assertValidPiAddress(piAddress);
                return this._getWithRetry(`/wallets/${addr}/balances`, { isSandbox: this.isSandbox });
            }
        };

        this.transactions = {
            /**
             * Sends WBP tokens to a user (App-to-User).
             * Supplying idempotencyKey prevents double-spends on network retries.
             * 사용자에게 WBP 토큰을 전송합니다 (App-to-User).
             * idempotencyKey를 넘기면 네트워크 재전송 시 이중 출금을 완벽히 방지합니다.
             */
            send: async (params) => {
                if (!params || typeof params !== 'object') {
                    throw new Error('Transaction parameters object is required.');
                }
                const targetAddr = assertValidPiAddress(params.recipientPublicKey || params.recipient);
                const numericAmount = Number(params.amount);
                if (!isFinite(numericAmount) || numericAmount <= 0) {
                    throw new Error('A valid transfer amount (number greater than 0) is required.');
                }

                const headers = {};
                if (params.idempotencyKey && typeof params.idempotencyKey === 'string') {
                    headers['Idempotency-Key'] = params.idempotencyKey.trim();
                }

                try {
                    const response = await this.client.post('/transactions', {
                        recipientPublicKey: targetAddr,
                        amount: numericAmount.toFixed(7),
                        idempotencyKey: headers['Idempotency-Key'] || undefined,
                        isSandbox: this.isSandbox
                    }, { headers });
                    return response.data;
                } catch (error) {
                    throw this._handleError(error);
                }
            }
        };

        this.payments = {
            /**
             * Creates an external merchant checkout session and returns a hosted payment URL & QR data.
             * 외부 가맹점 결제 세션(Checkout)을 생성하고 결제 페이지 링크/QR 데이터를 발급합니다.
             */
            createCheckout: async (params) => {
                if (!params || typeof params !== 'object') {
                    throw new Error('Checkout parameters object is required.');
                }
                const assetType = String(params.assetType || 'wbp').toLowerCase();
                if (assetType !== 'pi' && assetType !== 'wbp') {
                    throw new Error("assetType only supports 'pi' or 'wbp'.");
                }
                const numericAmount = Number(params.amount);
                if (!isFinite(numericAmount) || numericAmount <= 0) {
                    throw new Error('A valid payment amount (number greater than 0) is required.');
                }
                if (params.recipientAddress) {
                    assertValidPiAddress(params.recipientAddress);
                }

                try {
                    const response = await this.client.post('/payments/checkout', {
                        orderId: params.orderId || undefined,
                        amount: numericAmount.toFixed(7),
                        assetType,
                        recipientAddress: params.recipientAddress ? params.recipientAddress.trim() : undefined,
                        memo: params.memo || undefined,
                        returnUrl: params.returnUrl || undefined,
                        webhookUrl: params.webhookUrl || undefined,
                        metadata: params.metadata || undefined,
                        isSandbox: this.isSandbox
                    });
                    return response.data;
                } catch (error) {
                    throw this._handleError(error);
                }
            },

            /**
             * Queries the payment status and TxHash of a merchant checkout session (chk_...).
             * 가맹점 Checkout 세션(chk_...)의 결제 상태 및 TxHash를 조회합니다.
             */
            getCheckout: async (checkoutId) => {
                if (typeof checkoutId !== 'string' || !CHECKOUT_ID_REGEX.test(checkoutId.trim())) {
                    throw new Error('A valid checkoutId (chk_...) is required.');
                }
                return this._getWithRetry(`/payments/checkout/${checkoutId.trim()}`, { isSandbox: this.isSandbox });
            },

            /**
             * Verifies the status and on-chain TxHash of a non-custodial WBP payment (wbp_...).
             * 비수탁형 WBP 페이먼트 결제 건(wbp_...)의 상태 및 온체인 TxHash를 검증합니다.
             */
            get: async (paymentId) => {
                if (typeof paymentId !== 'string' || !PAYMENT_ID_REGEX.test(paymentId.trim())) {
                    throw new Error('A valid WBP paymentId (wbp_...) is required.');
                }
                return this._getWithRetry(`/payments/${paymentId.trim()}`, { isSandbox: this.isSandbox });
            }
        };

        this.wallets.getBalance = this.wallets.getBalance.bind(this);
        this.wallets.getBalances = this.wallets.getBalances.bind(this);
        this.transactions.send = this.transactions.send.bind(this);
        this.payments.createCheckout = this.payments.createCheckout.bind(this);
        this.payments.getCheckout = this.payments.getCheckout.bind(this);
        this.payments.get = this.payments.get.bind(this);
    }

    /**
     * Automatically retries GET requests on transient network/5xx errors.
     * 조회(GET) 요청에 대해 일시적 네트워크/5xx 오류 시 자동 재시도합니다.
     * @private
     */
    async _getWithRetry(path, params) {
        let lastError = null;
        for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
            try {
                const response = await this.client.get(path, { params });
                return response.data;
            } catch (error) {
                lastError = error;
                const status = error.response ? error.response.status : 0;
                const isRetryable = !status || status >= 500 || status === 429;
                if (!isRetryable || attempt === this.maxRetries) {
                    throw this._handleError(error);
                }
                await sleep(300 * Math.pow(2, attempt));
            }
        }
        throw this._handleError(lastError);
    }

    /**
     * Normalizes API errors into a standardized Error instance.
     * API 에러를 표준화된 형식으로 처리합니다.
     * @private
     */
    _handleError(error) {
        if (error && error.response && error.response.data) {
            const msg = error.response.data.message || `API request failed (HTTP ${error.response.status})`;
            const err = new Error(msg);
            err.statusCode = error.response.status;
            err.responseData = error.response.data;
            return err;
        }
        if (error && error.code === 'ECONNABORTED') {
            return new Error('Request timed out. Please try again shortly.');
        }
        if (error && error.request) {
            return new Error('Unable to connect to the server. Please check your network connection.');
        }
        return new Error(`An unexpected error occurred while processing the request: ${error ? error.message : 'Unknown error'}`);
    }
}

WbpSdk.verifyWebhookSignature = verifyWebhookSignature;

module.exports = { WbpSdk, ENVIRONMENTS, verifyWebhookSignature };
