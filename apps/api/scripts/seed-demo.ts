import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { DemoSeedService } from '../src/modules/demo/demo-seed.service';

// Wipes the database it points at. Importing the app opens no connection, so
// this check still runs before anything is touched.
async function main() {
  if (process.env.DEMO_MODE !== 'true') {
    console.error(
      'Refusing to run: seed-demo deletes all data. Set DEMO_MODE=true to confirm this database is a demo.',
    );
    process.exit(1);
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  const summary = await app.get(DemoSeedService).reset();
  console.log('Demo data reset:', summary);
  await app.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
