import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { S3Service } from './s3.service';
import { EmailService } from './email.service';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [S3Service, EmailService],
  exports: [S3Service, EmailService],
})
export class S3Module {}
