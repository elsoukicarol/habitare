import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import * as path from 'path';

export interface PdfData {
  signoffId: string;
  requestTitle: string;
  requestDescription: string;
  requestCategory: string;
  requestPriority: string;
  resolutionNotes: string;
  maintainerName: string;
  tenantName: string;
  buildingName: string;
  unitNumber: string;
  resolvedAt: Date;
  attachmentNames: string[];
}

@Injectable()
export class ResolutionPdfService {
  async generateSummaryPdf(data: PdfData): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const chunks: Buffer[] = [];

      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header
      doc.fontSize(20).font('Helvetica-Bold').text('Resolution Sign-off Document', {
        align: 'center',
      });
      doc.moveDown(0.5);
      doc.fontSize(10).font('Helvetica').fillColor('#666666').text(
        `Document ID: ${data.signoffId}`,
        { align: 'center' },
      );
      doc.moveDown(0.3);
      doc.text(`Generated: ${new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })}`, { align: 'center' });
      doc.moveDown(1);

      // Divider
      doc.strokeColor('#cccccc').lineWidth(1)
        .moveTo(50, doc.y).lineTo(550, doc.y).stroke();
      doc.moveDown(1);

      // Property Information
      doc.fillColor('#000000');
      this.addSection(doc, 'Property Information');
      this.addField(doc, 'Building', data.buildingName);
      this.addField(doc, 'Unit', data.unitNumber);
      doc.moveDown(0.5);

      // Parties
      this.addSection(doc, 'Parties');
      this.addField(doc, 'Maintainer', data.maintainerName);
      this.addField(doc, 'Tenant', data.tenantName);
      doc.moveDown(0.5);

      // Request Details
      this.addSection(doc, 'Maintenance Request Details');
      this.addField(doc, 'Title', data.requestTitle);
      this.addField(doc, 'Category', data.requestCategory);
      this.addField(doc, 'Priority', data.requestPriority);
      this.addField(doc, 'Description', data.requestDescription);
      doc.moveDown(0.5);

      // Resolution
      this.addSection(doc, 'Resolution');
      this.addField(doc, 'Resolved On', data.resolvedAt.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      }));
      this.addField(doc, 'Resolution Notes', data.resolutionNotes);
      doc.moveDown(0.5);

      // Attachments
      if (data.attachmentNames.length > 0) {
        this.addSection(doc, 'Attachments');
        data.attachmentNames.forEach((fileName, i) => {
          doc.fontSize(10).font('Helvetica').text(`${i + 1}. ${fileName}`);
        });
        doc.moveDown(0.5);
      }

      // Divider
      doc.strokeColor('#cccccc').lineWidth(1)
        .moveTo(50, doc.y).lineTo(550, doc.y).stroke();
      doc.moveDown(1);

      // Signature Section
      this.addSection(doc, 'Sign-off Agreement');
      doc.fontSize(10).font('Helvetica').text(
        'By signing this document, the tenant confirms that the maintenance request ' +
        'described above has been resolved to their satisfaction and agrees to the ' +
        'changes made.',
      );
      doc.moveDown(1.5);

      // Signature lines
      doc.fontSize(10).font('Helvetica');
      doc.text('Tenant Signature: ____________________________     Date: ________________');
      doc.moveDown(1);
      doc.text('Maintainer Signature: __________________________     Date: ________________');

      doc.end();
    });
  }

  private addSection(doc: PDFKit.PDFDocument, title: string): void {
    doc.fontSize(14).font('Helvetica-Bold').fillColor('#333333').text(title);
    doc.moveDown(0.3);
  }

  private addField(doc: PDFKit.PDFDocument, label: string, value: string): void {
    doc.fontSize(10).font('Helvetica-Bold').fillColor('#555555').text(`${label}: `, {
      continued: true,
    });
    doc.font('Helvetica').fillColor('#000000').text(value);
  }
}
