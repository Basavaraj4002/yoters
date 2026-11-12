export default () => ({
  environment: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  appName: process.env.APP_NAME || 'YOTERS Backend API',
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:3003').split(','),

  database: {
    url: process.env.DATABASE_URL || 'postgresql://postgres:1234@localhost:5432/yoters?schema=public',
  },

  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'yoters_dev_jwt_secret_must_be_overridden_in_prod',
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'yoters_dev_refresh_secret_must_be_overridden',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
    qrSecret: process.env.QR_SIGNING_SECRET || 'yoters_dev_qr_signing_secret_key_12345',
  },

  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholderKey',
    keySecret: process.env.RAZORPAY_KEY_SECRET || 'rzp_test_placeholderSecret',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || 'rzp_test_webhook_secret',
  },
});

