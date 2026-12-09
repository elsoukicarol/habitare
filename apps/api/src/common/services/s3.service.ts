import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Readable } from 'stream';

@Injectable()
export class S3Service {
  private readonly s3: S3Client;
  // Signs URLs that the mobile client opens directly. Separate from `s3` because
  // in local dev the API reaches S3Mock on localhost while a phone needs the
  // machine's LAN address, and the host is part of the signature.
  private readonly presigner: S3Client;
  private readonly bucket: string;

  constructor(private readonly configService: ConfigService) {
    this.bucket = this.configService.get<string>('AWS_S3_BUCKET', '');
    // Unset in production (real AWS). Set to an S3-compatible server such as
    // S3Mock (docker-compose.yml) for local development.
    const endpoint =
      this.configService.get<string>('AWS_S3_ENDPOINT') || undefined;
    const publicEndpoint =
      this.configService.get<string>('AWS_S3_PUBLIC_ENDPOINT') || endpoint;
    this.s3 = this.createClient(endpoint);
    this.presigner =
      publicEndpoint === endpoint ? this.s3 : this.createClient(publicEndpoint);
  }

  private createClient(endpoint: string | undefined): S3Client {
    return new S3Client({
      region: this.configService.get<string>('AWS_REGION', 'us-east-1'),
      credentials: {
        accessKeyId: this.configService.get<string>('AWS_ACCESS_KEY_ID', ''),
        secretAccessKey: this.configService.get<string>(
          'AWS_SECRET_ACCESS_KEY',
          '',
        ),
      },
      ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
    });
  }

  async upload(
    key: string,
    body: Buffer | Readable,
    contentType: string,
  ): Promise<string> {
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
    return key;
  }

  async getSignedUrl(key: string, expiresIn = 3600): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });
    return getSignedUrl(this.presigner, command, { expiresIn });
  }

  async getObject(
    key: string,
  ): Promise<{ body: Readable; contentType: string }> {
    try {
      const response = await this.s3.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
        }),
      );
      return {
        body: response.Body as Readable,
        contentType: response.ContentType || 'application/octet-stream',
      };
    } catch {
      throw new NotFoundException('File not found');
    }
  }

  async delete(key: string): Promise<void> {
    await this.s3.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }
}
