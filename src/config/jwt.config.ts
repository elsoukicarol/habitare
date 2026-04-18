import { JwtModuleOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

export const getJwtConfig = (configService: ConfigService): JwtModuleOptions => {
  const secret = configService.get<string>('JWT_SECRET');
  if (!secret) {
    throw new Error('JWT_SECRET must be set');
  }
  return {
    secret,
    signOptions: {
      expiresIn: configService.get<string>('JWT_EXPIRES_IN', '1h') as any,
    },
  };
};
