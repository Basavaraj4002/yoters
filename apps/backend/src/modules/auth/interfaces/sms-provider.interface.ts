export interface ISmsProvider {
  sendOtp(phone: string, otp: string): Promise<boolean>;
  sendTransactionalMessage(phone: string, message: string): Promise<boolean>;
}

export const SMS_PROVIDER_TOKEN = 'SMS_PROVIDER_TOKEN';

