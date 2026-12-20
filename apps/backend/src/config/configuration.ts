export default () => ({
  environment: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3000', 10),
  appName: process.env.APP_NAME || 'YOTERS Backend API',
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:3004').split(','),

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

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  },

  sms: {
    provider: process.env.SMS_PROVIDER || 'mock',
    apiKey: process.env.SMS_API_KEY || '',
    senderId: process.env.SMS_SENDER_ID || 'YOTERS',
    twilio: {
      accountSid: process.env.TWILIO_ACCOUNT_SID || '',
      authToken: process.env.TWILIO_AUTH_TOKEN || '',
      phoneNumber: process.env.TWILIO_PHONE_NUMBER || '',
    },
  },

  email: {
    provider: process.env.EMAIL_PROVIDER || 'mock',
    apiKey: process.env.EMAIL_API_KEY || '',
    from: process.env.EMAIL_FROM || 'YOTERS <noreply@yoters.com>',
    smtp: {
      host: process.env.SMTP_HOST || '',
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      user: process.env.SMTP_USER || '',
      pass: process.env.SMTP_PASS || '',
    },
  },

  notifications: {
    firebase: {
      projectId: process.env.FIREBASE_PROJECT_ID || '',
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL || '',
      privateKey: process.env.FIREBASE_PRIVATE_KEY || '',
    },
  },

  location: {
    provider: process.env.GEOCODING_PROVIDER || 'osm',
    googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
  },

  storage: {
    driver: process.env.STORAGE_DRIVER || 'local',
    localPath: process.env.STORAGE_LOCAL_PATH || './uploads',
    s3: {
      endpoint: process.env.S3_ENDPOINT || '',
      region: process.env.S3_REGION || 'ap-south-1',
      bucket: process.env.S3_BUCKET_NAME || '',
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    },
  },

  finance: {
    gstRateBps: parseInt(process.env.FINANCE_GST_RATE_BPS || '1800', 10),
    taxPolicyApproved: process.env.FINANCE_TAX_POLICY_APPROVED === 'true',
    defaultCommissionRateBps: parseInt(process.env.FINANCE_DEFAULT_COMMISSION_RATE_BPS || '1000', 10),
  },

  delivery: {
    platformMaxRadiusKm: parseFloat(process.env.DELIVERY_PLATFORM_MAX_RADIUS_KM || '15.0'),
    defaultRestaurantRadiusKm: parseFloat(process.env.DELIVERY_DEFAULT_RADIUS_KM || '8.0'),
    defaultDeliveryFeePaise: parseInt(process.env.DELIVERY_DEFAULT_FEE_PAISE || '4000', 10),
    maxAllowedFeePaise: parseInt(process.env.DELIVERY_MAX_ALLOWED_FEE_PAISE || '25000', 10),
    policyApproved: process.env.DELIVERY_POLICY_APPROVED !== 'false',
  },
});
