import { resolveDbConnection, toPgBossConnection } from './db-connection';

const env =
  (vars: Record<string, string>) =>
  (key: string): string | undefined =>
    vars[key];

describe('resolveDbConnection', () => {
  const pooled = 'postgresql://u:p@ep-x-pooler.example/db?sslmode=require';
  const direct = 'postgresql://u:p@ep-x.example/db?sslmode=require';

  it('uses the pooled DATABASE_URL for app queries', () => {
    expect(
      resolveDbConnection(
        env({ DATABASE_URL: pooled, DATABASE_URL_UNPOOLED: direct }),
      ),
    ).toEqual({ url: pooled });
  });

  it('prefers DATABASE_URL_UNPOOLED where a session is needed', () => {
    expect(
      resolveDbConnection(
        env({ DATABASE_URL: pooled, DATABASE_URL_UNPOOLED: direct }),
        { direct: true },
      ),
    ).toEqual({ url: direct });
  });

  it('falls back to DATABASE_URL when no direct URL is set', () => {
    expect(
      resolveDbConnection(env({ DATABASE_URL: direct }), { direct: true }),
    ).toEqual({ url: direct });
  });

  it('falls back to the DB_* fields without any URL', () => {
    expect(
      resolveDbConnection(env({ DB_HOST: 'db', DB_NAME: 'app' }), {
        direct: true,
      }),
    ).toMatchObject({ host: 'db', database: 'app', port: 5432 });
  });

  it('maps a URL to pg-boss connectionString', () => {
    expect(toPgBossConnection({ url: direct })).toEqual({
      connectionString: direct,
    });
  });
});
