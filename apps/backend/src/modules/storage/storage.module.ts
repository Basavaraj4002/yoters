import { Global, Module } from '@nestjs/common';
import { STORAGE_PROVIDER_TOKEN } from './interfaces/storage-provider.interface';
import { LocalStorageProvider } from './adapters/local-storage.provider';

@Global()
@Module({
  providers: [
    {
      provide: STORAGE_PROVIDER_TOKEN,
      useClass: LocalStorageProvider,
    },
  ],
  exports: [STORAGE_PROVIDER_TOKEN],
})
export class StorageModule {}

