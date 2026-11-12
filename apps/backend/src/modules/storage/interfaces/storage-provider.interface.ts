export interface UploadResult {
  url: string;
  key: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface IStorageProvider {
  uploadFile(
    fileBuffer: Buffer,
    fileName: string,
    mimeType: string,
    folder?: string,
  ): Promise<UploadResult>;
  deleteFile(key: string): Promise<boolean>;
  getFileUrl(key: string): string;
}

export const STORAGE_PROVIDER_TOKEN = 'STORAGE_PROVIDER_TOKEN';

