import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsEnum } from 'class-validator';
import { DocumentType } from '@prisma/client';

export class UploadDocumentDto {
  @ApiProperty({ enum: DocumentType, example: DocumentType.FSSAI_CERTIFICATE })
  @IsNotEmpty()
  @IsEnum(DocumentType)
  type: DocumentType;

  @ApiProperty({ example: 'https://storage.yoters.com/docs/fssai_cert_123.pdf' })
  @IsNotEmpty()
  @IsString()
  fileUrl: string;

  @ApiProperty({ example: 'fssai_cert_123.pdf' })
  @IsNotEmpty()
  @IsString()
  fileName: string;
}

