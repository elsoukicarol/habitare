import * as admin from 'firebase-admin';
import { ConfigService } from '@nestjs/config';

export const initializeFirebase = (configService: ConfigService) => {
  const projectId = configService.get<string>('FIREBASE_PROJECT_ID');

  if (!projectId) {
    console.warn('Firebase not configured — push notifications disabled');
    return null;
  }

  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId,
        clientEmail: configService.get<string>('FIREBASE_CLIENT_EMAIL'),
        privateKey: configService
          .get<string>('FIREBASE_PRIVATE_KEY', '')
          .replace(/\\n/g, '\n'),
      }),
    });
    console.info('Firebase initialized - push notifications enabled');
  }

  return admin.messaging();
};
