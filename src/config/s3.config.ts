import { ConfigService } from '@nestjs/config';

export const getS3Config = (configService: ConfigService) => ({
  region: configService.get<string>('AWS_REGION', 'us-east-1'),
  bucket: configService.get<string>('AWS_S3_BUCKET', ''),
  accessKeyId: configService.get<string>('AWS_ACCESS_KEY_ID', ''),
  secretAccessKey: configService.get<string>('AWS_SECRET_ACCESS_KEY', ''),
});
