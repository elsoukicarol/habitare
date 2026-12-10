import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { networkInterfaces } from 'os';
import { isDemoMode } from '../demo/demo';

function getLocalIp(): string {
  const nets = networkInterfaces();
  for (const iface of Object.values(nets)) {
    for (const net of iface ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return 'localhost';
}

@Injectable()
export class EmailService {
  private readonly ses: SESClient;
  private readonly fromEmail: string;
  private readonly appUrl: string;
  /** Demo mode never sends: public accounts could otherwise email anyone. */
  private readonly suppressed: boolean;
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly configService: ConfigService) {
    this.ses = new SESClient({
      region: this.configService.get<string>('AWS_REGION', 'us-east-1'),
      credentials: {
        accessKeyId: this.configService.get<string>('AWS_ACCESS_KEY_ID', ''),
        secretAccessKey: this.configService.get<string>('AWS_SECRET_ACCESS_KEY', ''),
      },
    });
    this.fromEmail = this.configService.get<string>('SES_FROM_EMAIL', '');
    this.suppressed = isDemoMode((key) => this.configService.get<string>(key));

    const configuredUrl = this.configService.get<string>('APP_URL', '');
    if (configuredUrl) {
      this.appUrl = configuredUrl;
    } else {
      const ip = getLocalIp();
      this.appUrl = `exp://${ip}:8081`;
    }
  }

  async sendInviteEmail(
    to: string,
    token: string,
    role: string,
    inviterName: string,
  ): Promise<void> {
    if (this.suppressed) {
      this.logger.log(`Demo mode: invite email to ${to} not sent`);
      return;
    }
    const acceptUrl = `${this.appUrl}/invite/${token}`;
    const roleLabel = role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();

    const html = `
      <h2>You've been invited to join the property management platform</h2>
      <p><strong>${inviterName}</strong> has invited you as a <strong>${roleLabel}</strong>.</p>
      <p>Click the link below to set up your account. This invitation expires in 48 hours.</p>
      <p><a href="${acceptUrl}" style="background:#4F46E5;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;display:inline-block;">Accept Invitation</a></p>
      <p style="color:#6B7280;font-size:12px;">Or copy this link: ${acceptUrl}</p>
      <p style="color:#6B7280;font-size:12px;">If you did not expect this invitation, you can safely ignore this email.</p>
    `;

    try {
      await this.ses.send(
        new SendEmailCommand({
          Source: this.fromEmail,
          Destination: { ToAddresses: [to] },
          Message: {
            Subject: { Data: `You've been invited as a ${roleLabel}` },
            Body: { Html: { Data: html } },
          },
        }),
      );
    } catch (err) {
      this.logger.error(`Failed to send invite email to ${to}`, err);
      throw err;
    }
  }

  async sendPasswordResetEmail(to: string, rawToken: string): Promise<void> {
    if (this.suppressed) {
      this.logger.log(`Demo mode: password reset email to ${to} not sent`);
      return;
    }
    const resetUrl = `${this.appUrl}/reset-password?token=${rawToken}`;

    const html = `
      <h2>Reset your password</h2>
      <p>We received a request to reset your password. Use the link below to choose a new one. This link expires in 1 hour.</p>
      <p><a href="${resetUrl}" style="background:#4F46E5;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;display:inline-block;">Reset Password</a></p>
      <p style="color:#6B7280;font-size:12px;">Or copy this link: ${resetUrl}</p>
      <p style="color:#6B7280;font-size:12px;">If you did not request a password reset, you can safely ignore this email.</p>
    `;

    try {
      await this.ses.send(
        new SendEmailCommand({
          Source: this.fromEmail,
          Destination: { ToAddresses: [to] },
          Message: {
            Subject: { Data: 'Reset your password' },
            Body: { Html: { Data: html } },
          },
        }),
      );
    } catch (err) {
      this.logger.error(`Failed to send password reset email to ${to}`, err);
      throw err;
    }
  }
}
