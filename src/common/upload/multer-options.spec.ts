import {
  MAX_UPLOAD_BYTES,
  IMAGE_MIME_TYPES,
  IMAGE_OR_DOCUMENT_MIME_TYPES,
  multerOptions,
} from './multer-options';
import { BadRequestException } from '@nestjs/common';

describe('multerOptions', () => {
  it('sets MAX_UPLOAD_BYTES at exactly 10 MB', () => {
    expect(MAX_UPLOAD_BYTES).toBe(10 * 1024 * 1024);
  });

  it('every interceptor config carries the fileSize limit', () => {
    for (const types of [IMAGE_MIME_TYPES, IMAGE_OR_DOCUMENT_MIME_TYPES]) {
      const opts = multerOptions(types);
      expect(opts.limits?.fileSize).toBe(MAX_UPLOAD_BYTES);
    }
  });

  it('fileFilter accepts whitelisted MIME types', (done) => {
    const opts = multerOptions(IMAGE_MIME_TYPES);
    opts.fileFilter!(
      {} as any,
      { mimetype: 'image/jpeg' } as any,
      (err: unknown, accepted?: boolean) => {
        expect(err).toBeNull();
        expect(accepted).toBe(true);
        done();
      },
    );
  });

  it('fileFilter rejects other MIME types with BadRequestException', (done) => {
    const opts = multerOptions(IMAGE_MIME_TYPES);
    opts.fileFilter!(
      {} as any,
      { mimetype: 'application/x-msdownload' } as any,
      (err: unknown, accepted?: boolean) => {
        expect(err).toBeInstanceOf(BadRequestException);
        expect((err as Error).message).toMatch(/Unsupported file type/);
        expect(accepted).toBe(false);
        done();
      },
    );
  });
});
