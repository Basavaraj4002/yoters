import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { IStorageProvider, UploadResult } from '../interfaces/storage-provider.interface';

@Injectable()
export class LocalStorageProvider implements IStorageProvider {
  private readonly logger = new Logger(LocalStorageProvider.name);
  private readonly uploadRootDir: string;
  private readonly appUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.uploadRootDir = path.resolve(process.cwd(), 'uploads');
    this.appUrl = this.configService.get<string>('appUrl', 'http://localhost:3000');

    if (!fs.existsSync(this.uploadRootDir)) {
      fs.mkdirSync(this.uploadRootDir, { recursive: true });
    }
  }

  async uploadFile(
    fileBuffer: Buffer,
    originalFileName: string,
    mimeType: string,
    folder = 'menu-items',
  ): Promise<UploadResult> {
    const targetFolder = path.join(this.uploadRootDir, folder);
    if (!fs.existsSync(targetFolder)) {
      fs.mkdirSync(targetFolder, { recursive: true });
    }

    const ext = path.extname(originalFileName) || '.jpg';
    const uniqueFileName = `${uuidv4()}${ext}`;
    const destinationPath = path.join(targetFolder, uniqueFileName);

    await fs.promises.writeFile(destinationPath, fileBuffer);

    const key = `${folder}/${uniqueFileName}`;
    const url = `${this.appUrl}/uploads/${key}`;

    this.logger.log(`File saved locally: ${destinationPath} -> ${url}`);

    return {
      url,
      key,
      fileName: uniqueFileName,
      mimeType,
      sizeBytes: fileBuffer.length,
    };
  }

  async deleteFile(key: string): Promise<boolean> {
    try {
      const fullPath = path.join(this.uploadRootDir, key);
      if (fs.existsSync(fullPath)) {
        await fs.promises.unlink(fullPath);
        return true;
      }
      return false;
    } catch (err) {
      this.logger.error(`Failed to delete local file ${key}: ${(err as Error).message}`);
      return false;
    }
  }

  getFileUrl(key: string): string {
    return `${this.appUrl}/uploads/${key}`;
  }
}

