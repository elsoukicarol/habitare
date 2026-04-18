import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import * as path from 'path';
import { Attachment } from './entities/attachment.entity';
import { AttachmentEntityType, AttachmentKind } from './attachment-kind.enum';
import { S3Service } from '../services/s3.service';

interface PersistParams {
  entityType: AttachmentEntityType;
  entityId: string;
  kind: AttachmentKind;
  filename: string;
  contentType: string;
  sizeBytes: number;
  s3Key: string;
  description?: string | null;
  manager?: EntityManager;
}

@Injectable()
export class AttachmentsService {
  constructor(
    @InjectRepository(Attachment)
    private readonly repo: Repository<Attachment>,
    private readonly s3: S3Service,
  ) {}

  /**
   * Compose a deterministic S3 key for a new upload. Callers do the S3
   * upload themselves; we only produce the key so the upload can be
   * pre-staged *before* the DB transaction.
   */
  buildKey(entityId: string, kind: AttachmentKind, filename: string): string {
    const ext = path.extname(filename);
    return `${kind}/${entityId}/${uuidv4()}${ext}`;
  }

  async uploadFile(
    buffer: Buffer,
    contentType: string,
    s3Key: string,
  ): Promise<void> {
    await this.s3.upload(s3Key, buffer, contentType);
  }

  /**
   * Persist attachment metadata. Accepts an optional transactional manager
   * so producing services can include the row in their tx.
   */
  async persist(params: PersistParams): Promise<Attachment> {
    const repo = params.manager
      ? params.manager.getRepository(Attachment)
      : this.repo;
    return repo.save(
      repo.create({
        entityType: params.entityType,
        entityId: params.entityId,
        kind: params.kind,
        filename: params.filename,
        contentType: params.contentType,
        sizeBytes: params.sizeBytes,
        s3Key: params.s3Key,
        description: params.description ?? null,
      }),
    );
  }

  async findByEntity(
    entityType: AttachmentEntityType,
    entityId: string,
    kind?: AttachmentKind,
  ): Promise<Attachment[]> {
    return this.repo.find({
      where: kind ? { entityType, entityId, kind } : { entityType, entityId },
      order: { createdAt: 'ASC' },
    });
  }

  async findOneByKind(
    entityType: AttachmentEntityType,
    entityId: string,
    kind: AttachmentKind,
  ): Promise<Attachment | null> {
    return this.repo.findOne({
      where: { entityType, entityId, kind },
      order: { createdAt: 'DESC' },
    });
  }

  async requireOneByKind(
    entityType: AttachmentEntityType,
    entityId: string,
    kind: AttachmentKind,
  ): Promise<Attachment> {
    const attachment = await this.findOneByKind(entityType, entityId, kind);
    if (!attachment) {
      throw new NotFoundException('Attachment not found');
    }
    return attachment;
  }

  async getSignedUrl(attachment: Attachment): Promise<string> {
    return this.s3.getSignedUrl(attachment.s3Key);
  }

  async getStream(attachment: Attachment) {
    return this.s3.getObject(attachment.s3Key);
  }
}
