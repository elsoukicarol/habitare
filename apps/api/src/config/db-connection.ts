/**
 * One source of truth for how the API reaches Postgres. Used by TypeORM (the
 * app and the migration CLI) and by pg-boss, so they can never point at
 * different databases.
 *
 * - `DATABASE_URL` set (hosted Postgres such as Neon): the URL wins. TLS is
 *   controlled by its own `sslmode` parameter, e.g. `?sslmode=require`. Use a
 *   direct, non-pooled URL: pg-boss needs a session-level connection.
 * - Otherwise: the discrete `DB_*` variables, defaulting to a local database.
 */
export type DbConnection =
  | { url: string }
  | {
      host: string;
      port: number;
      username: string;
      password: string;
      database: string;
    };

type Getter = (key: string) => string | undefined;

export function resolveDbConnection(get: Getter): DbConnection {
  const url = get('DATABASE_URL');
  if (url) return { url };
  return {
    host: get('DB_HOST') ?? 'localhost',
    port: Number(get('DB_PORT') ?? 5432),
    username: get('DB_USERNAME') ?? 'postgres',
    password: get('DB_PASSWORD') ?? 'postgres',
    database: get('DB_NAME') ?? 'tenant_landlord_app',
  };
}

/** The same connection in pg-boss's option names. */
export function toPgBossConnection(conn: DbConnection) {
  if ('url' in conn) return { connectionString: conn.url };
  return {
    host: conn.host,
    port: conn.port,
    user: conn.username,
    password: conn.password,
    database: conn.database,
  };
}
