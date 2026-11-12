export interface GoogleTokenPayload {
  email: string;
  emailVerified: boolean;
  name?: string;
  givenName?: string;
  familyName?: string;
  picture?: string;
  sub: string; // Google User ID
}

export interface IGoogleAuthVerifier {
  verifyIdToken(idToken: string): Promise<GoogleTokenPayload>;
}

export const GOOGLE_AUTH_VERIFIER_TOKEN = Symbol('IGoogleAuthVerifier');

