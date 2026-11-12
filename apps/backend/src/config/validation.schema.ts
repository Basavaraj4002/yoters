import * as Joi from 'joi';

export const environmentValidationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test', 'staging').default('development'),
  PORT: Joi.number().default(3000),
  APP_NAME: Joi.string().default('YOTERS Backend API'),
  APP_URL: Joi.string().default('http://localhost:3000'),
  CORS_ORIGINS: Joi.string().default('http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:3003'),

  // Database
  DATABASE_URL: Joi.string().default('postgresql://postgres:1234@localhost:5432/yoters?schema=public'),

  // Redis
  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').default(''),

  // Security & JWT
  JWT_SECRET: Joi.string().min(16).default('yoters_dev_jwt_secret_must_be_overridden_in_prod'),
  JWT_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_SECRET: Joi.string().min(16).default('yoters_dev_refresh_secret_must_be_overridden'),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('30d'),
  QR_SIGNING_SECRET: Joi.string().min(16).default('yoters_dev_qr_signing_secret_key_12345'),

  // Payment Gateway (Razorpay)
  RAZORPAY_KEY_ID: Joi.string().default('rzp_test_placeholderKey'),
  RAZORPAY_KEY_SECRET: Joi.string().default('rzp_test_placeholderSecret'),
  RAZORPAY_WEBHOOK_SECRET: Joi.string().default('rzp_test_webhook_secret'),

  // Google OAuth
  GOOGLE_CLIENT_ID: Joi.string().allow('').default(''),
  GOOGLE_CLIENT_SECRET: Joi.string().allow('').default(''),

  // SMS Provider
  SMS_PROVIDER: Joi.string().valid('mock', 'twilio', 'msg91').default('mock'),
  SMS_API_KEY: Joi.string().allow('').default(''),
  SMS_SENDER_ID: Joi.string().allow('').default('YOTERS'),
  TWILIO_ACCOUNT_SID: Joi.string().allow('').default(''),
  TWILIO_AUTH_TOKEN: Joi.string().allow('').default(''),
  TWILIO_PHONE_NUMBER: Joi.string().allow('').default(''),

  // Email Provider
  EMAIL_PROVIDER: Joi.string().valid('mock', 'resend', 'smtp').default('mock'),
  EMAIL_API_KEY: Joi.string().allow('').default(''),
  EMAIL_FROM: Joi.string().default('YOTERS <noreply@yoters.com>'),
  SMTP_HOST: Joi.string().allow('').default(''),
  SMTP_PORT: Joi.number().default(587),
  SMTP_USER: Joi.string().allow('').default(''),
  SMTP_PASS: Joi.string().allow('').default(''),

  // Push Notifications (Firebase)
  FIREBASE_PROJECT_ID: Joi.string().allow('').default(''),
  FIREBASE_CLIENT_EMAIL: Joi.string().allow('').default(''),
  FIREBASE_PRIVATE_KEY: Joi.string().allow('').default(''),

  // Location & Geocoding
  GEOCODING_PROVIDER: Joi.string().valid('osm', 'google').default('osm'),
  GOOGLE_MAPS_API_KEY: Joi.string().allow('').default(''),

  // File Storage
  STORAGE_DRIVER: Joi.string().valid('local', 's3').default('local'),
  STORAGE_LOCAL_PATH: Joi.string().default('./uploads'),
  S3_ENDPOINT: Joi.string().allow('').default(''),
  S3_REGION: Joi.string().default('ap-south-1'),
  S3_BUCKET_NAME: Joi.string().allow('').default(''),
  AWS_ACCESS_KEY_ID: Joi.string().allow('').default(''),
  AWS_SECRET_ACCESS_KEY: Joi.string().allow('').default(''),
});
