# How NestJS Works — A Practical Guide

This document explains the core concepts of NestJS using examples from this project.

## Table of Contents

- [What is NestJS?](#what-is-nestjs)
- [Core Concepts](#core-concepts)
  - [Modules](#modules)
  - [Controllers](#controllers)
  - [Services (Providers)](#services-providers)
  - [Dependency Injection](#dependency-injection)
- [Request Lifecycle](#request-lifecycle)
- [Key Building Blocks](#key-building-blocks)
  - [DTOs and Validation](#dtos-and-validation)
  - [Entities (TypeORM)](#entities-typeorm)
  - [Guards](#guards)
  - [Decorators](#decorators)
  - [Interceptors](#interceptors)
  - [Exception Filters](#exception-filters)
  - [Pipes](#pipes)
- [Authentication with Passport](#authentication-with-passport)
- [Database with TypeORM](#database-with-typeorm)
- [Event-Driven Architecture](#event-driven-architecture)
- [File Uploads](#file-uploads)
- [Configuration Management](#configuration-management)
- [Application Bootstrap](#application-bootstrap)

---

## What is NestJS?

NestJS is a Node.js framework for building server-side applications. It uses TypeScript and is inspired by Angular's architecture. It provides:

- A modular, organized structure
- Built-in dependency injection
- Decorators for defining routes, validation, and metadata
- A rich ecosystem of official packages (TypeORM, Passport, config, WebSockets, etc.)

---

## Core Concepts

### Modules

A **module** is a class decorated with `@Module()`. It groups related components together. Every NestJS app has at least one module: the root `AppModule`.

```typescript
// src/app.module.ts — the root module
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),  // Third-party modules
    TypeOrmModule.forRootAsync({ ... }),        // Database connection
    EventEmitterModule.forRoot(),              // Event system
    S3Module,                                  // Global file storage
    AuthModule,                                // Feature modules
    UsersModule,
    BuildingsModule,
    RequestsModule,
    AnnouncementsModule,
    NotificationsModule,
  ],
})
export class AppModule {}
```

Each feature module declares its own controllers, providers, and imports:

```typescript
// Example: src/modules/auth/auth.module.ts
@Module({
  imports: [
    UsersModule,           // Import other modules to use their services
    PassportModule,
    JwtModule.registerAsync({ ... }),
  ],
  controllers: [AuthController],   // Handles HTTP requests
  providers: [AuthService, JwtStrategy],  // Business logic + strategies
})
export class AuthModule {}
```

**Key points:**
- `imports` — Other modules whose exported providers you need.
- `controllers` — Classes that handle incoming HTTP requests.
- `providers` — Services, strategies, and other injectable classes.
- `exports` — Providers that other modules can use when they import this module.

---

### Controllers

A **controller** handles incoming HTTP requests and returns responses. It uses decorators to define routes.

```typescript
// src/modules/buildings/buildings.controller.ts
@Controller('buildings')                    // Base route: /api/v1/buildings
export class BuildingsController {          // Guards are global (APP_GUARD) — see Guards
  constructor(private buildingsService: BuildingsService) {}

  @Post()                                   // POST /api/v1/buildings
  @Roles(Role.SUPER_ADMIN)                  // Only super admins
  create(
    @CurrentUser() user: User,              // Extract user from request
    @Body() dto: CreateBuildingDto,          // Parse and validate body
  ) {
    return this.buildingsService.create(user.id, dto);
  }

  @Get(':id')                               // GET /api/v1/buildings/:id
  @Roles(Role.SUPER_ADMIN, Role.MAINTAINER)
  findOne(
    @Param('id', ParseUUIDPipe) id: string, // Extract and validate URL parameter
    @CurrentUser() user: User,
  ) {
    return this.buildingsService.findById(id, user); // service checks tenancy
  }
}
```

**Common decorators:**
| Decorator        | Purpose                                    |
| ---------------- | ------------------------------------------ |
| `@Controller()`  | Define route prefix                        |
| `@Get()`, `@Post()`, `@Patch()`, `@Delete()` | HTTP method handlers |
| `@Body()`        | Extract request body                       |
| `@Param()`       | Extract URL parameters                     |
| `@Query()`       | Extract query parameters                   |
| `@UseGuards()`   | Apply guards to routes                     |
| `@UseInterceptors()` | Apply interceptors (e.g., file upload) |

---

### Services (Providers)

A **service** contains business logic. It is a class decorated with `@Injectable()`.

```typescript
// src/modules/buildings/buildings.service.ts
@Injectable()
export class BuildingsService {
  constructor(
    @InjectRepository(Building)
    private buildingsRepo: Repository<Building>,   // TypeORM repository
    @InjectRepository(Unit)
    private unitsRepo: Repository<Unit>,
    private usersService: UsersService,            // Injected from UsersModule
  ) {}

  async create(createdById: string, dto: CreateBuildingDto): Promise<Building> {
    const building = this.buildingsRepo.create({
      ...dto,
      createdById,
    });
    return this.buildingsRepo.save(building);
  }
}
```

Services are where you put:
- Database queries
- Business rules and validation
- Calls to other services
- External API calls (e.g., S3 uploads)

---

### Dependency Injection

NestJS automatically creates and injects instances of classes. You declare dependencies in the constructor, and NestJS provides them.

```typescript
// AuthService depends on UsersService and JwtService
@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,    // NestJS injects this
    private jwtService: JwtService,        // NestJS injects this
  ) {}
}
```

**How it works:**
1. You register a class as a provider in a module.
2. NestJS creates a single instance (singleton by default).
3. Any class that declares it in its constructor receives the same instance.
4. To use a provider from another module, that module must `export` the provider, and you must `import` the module.

---

## Request Lifecycle

When an HTTP request arrives, NestJS processes it through several layers in order:

```
Incoming Request
       │
       ▼
  Middleware           (e.g., CORS, logging)
       │
       ▼
  Guards               (e.g., JwtAuthGuard → RolesGuard)
       │                 ↳ Can reject the request (401/403)
       ▼
  Interceptors (before) (e.g., TransformInterceptor — sets up response wrapper)
       │
       ▼
  Pipes                 (e.g., ValidationPipe — validates DTOs)
       │                 ↳ Can reject with 400 Bad Request
       ▼
  Controller Method     (your route handler runs)
       │
       ▼
  Service Logic         (business logic, database calls, S3 uploads)
       │
       ▼
  Interceptors (after)  (TransformInterceptor — wraps in { success, data, message, ... })
       │
       ▼
  Exception Filters     (HttpExceptionFilter — if an error was thrown)
       │
       ▼
  Response Sent
```

---

## Key Building Blocks

### DTOs and Validation

A **DTO** (Data Transfer Object) defines the shape of data for a request. Combined with `class-validator`, it automatically validates incoming data.

```typescript
// src/modules/auth/dto/register.dto.ts
export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsString()
  fullName: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsEnum(Role)
  role: Role;
}
```

The global `ValidationPipe` (set up in `main.ts`) automatically:
- Validates incoming data against the DTO decorators
- Strips properties not defined in the DTO (`whitelist: true`)
- Rejects requests with unknown properties (`forbidNonWhitelisted: true`)
- Transforms plain objects into DTO class instances (`transform: true`)

If validation fails, the HttpExceptionFilter returns:

```json
{
  "success": false,
  "data": null,
  "message": "Validation failed",
  "statusCode": 400,
  "errors": [
    "email must be an email",
    "password must be longer than or equal to 8 characters"
  ],
  "timestamp": "2026-03-09T12:00:00.000Z"
}
```

---

### Entities (TypeORM)

An **entity** maps a TypeScript class to a database table.

```typescript
// src/modules/users/entities/user.entity.ts
@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  email: string;

  @Column()
  @Exclude()                    // Hidden from API responses
  password: string;

  @Column()
  fullName: string;

  @Column({ type: 'enum', enum: Role })
  role: Role;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
```

**Relationships** are defined with decorators:

```typescript
// Building has many Units
@Entity('buildings')
export class Building {
  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'maintainer_id' })
  maintainer: User | null;                // Many buildings → one maintainer

  @OneToMany(() => Unit, unit => unit.building)
  units: Unit[];                          // One building → many units
}

// Unit belongs to Building, optionally has a Tenant
@Entity('units')
export class Unit {
  @ManyToOne(() => Building, building => building.units)
  @JoinColumn({ name: 'buildingId' })
  building: Building;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'tenantId' })
  tenant: User;
}
```

**Array columns** for storing lists (e.g., S3 keys):

```typescript
@Column('simple-array', { name: 'photo_paths', nullable: true })
photoPaths: string[];
```

**Nullable timestamps** require explicit type for PostgreSQL:

```typescript
@Column({ name: 'scheduled_date', type: 'timestamp', nullable: true })
scheduledDate: Date | null;
```

---

### Guards

A **guard** decides whether a request should proceed. It runs before the route handler.

**JwtAuthGuard** — checks for a valid JWT token:

```typescript
// src/common/guards/jwt-auth.guard.ts
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
```

This extends Passport's built-in guard. It automatically extracts the token, validates it using the JwtStrategy, and attaches the user to the request.

**RolesGuard** — checks if the user has the required role:

```typescript
// src/common/guards/roles.guard.ts
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>('roles', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles) return true;  // No roles required, allow access
    const { user } = context.switchToHttp().getRequest();
    return requiredRoles.includes(user.role);
  }
}
```

Usage on a controller:

```typescript
@Roles(Role.SUPER_ADMIN)                 // Require SUPER_ADMIN role
@Post()
create() { ... }
```

In this project the guards are not applied per controller. `AppModule`
registers `ThrottlerGuard`, `JwtAuthGuard` and `RolesGuard` as global
`APP_GUARD` providers, so every route requires a valid JWT unless it is marked
`@Public()`, and `@Roles()` narrows it further:

```typescript
// src/app.module.ts
providers: [
  { provide: APP_GUARD, useClass: ThrottlerGuard },
  { provide: APP_GUARD, useClass: JwtAuthGuard },
  { provide: APP_GUARD, useClass: RolesGuard },
],
```

---

### Decorators

**Custom decorators** add metadata or extract data from requests.

```typescript
// @Roles() — sets metadata for RolesGuard
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);

// @CurrentUser() — extracts user from request
export const CurrentUser = createParamDecorator(
  (data: string, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;
    return data ? user?.[data] : user;
  },
);
```

Usage:

```typescript
@Get('me')
getProfile(@CurrentUser() user: User) {       // Gets full user object
  return user;
}

@Get('my-id')
getId(@CurrentUser('id') userId: string) {    // Gets just the id
  return userId;
}
```

---

### Interceptors

An **interceptor** can transform the response or add logic before/after the handler.

```typescript
// src/common/interceptors/transform.interceptor.ts
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<ApiResponse<T>> {
    const statusCode = context.switchToHttp().getResponse().statusCode;

    return next.handle().pipe(
      map((data) => ({
        success: true,
        data,
        message: 'Success',
        statusCode,
        timestamp: new Date().toISOString(),
      })),
    );
  }
}
```

This means every successful API response has the shape:

```json
{
  "success": true,
  "data": { ... },
  "message": "Success",
  "statusCode": 200,
  "timestamp": "2026-03-09T12:00:00.000Z"
}
```

---

### Exception Filters

An **exception filter** catches errors and formats the response.

```typescript
// src/common/filters/http-exception.filter.ts
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const status = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    // Extract message, handle validation error arrays
    // ...

    response.status(status).json({
      success: false,
      data: null,
      message,
      statusCode: status,
      ...(errors && { errors }),    // Validation errors array
      timestamp: new Date().toISOString(),
    });
  }
}
```

All errors return a consistent shape:

```json
{
  "success": false,
  "data": null,
  "message": "Building not found",
  "statusCode": 404,
  "timestamp": "2026-03-09T12:00:00.000Z"
}
```

---

### Pipes

A **pipe** transforms or validates input data. The most common is `ValidationPipe`.

```typescript
// Applied globally in main.ts
app.useGlobalPipes(new ValidationPipe({
  whitelist: true,              // Strip unknown properties
  forbidNonWhitelisted: true,   // Reject requests with unknown properties
  transform: true,              // Auto-transform payloads to DTO instances
}));
```

---

## Authentication with Passport

NestJS integrates with Passport.js for authentication strategies.

### How JWT Authentication Works

**1. Strategy** — Defines how to validate tokens:

```typescript
// src/modules/auth/strategies/jwt.strategy.ts
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private usersService: UsersService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: configService.get('JWT_SECRET'),
    });
  }

  async validate(payload: any) {
    // Called after token is verified. Returns the user object
    // that gets attached to request.user
    return this.usersService.findById(payload.sub);
  }
}
```

**2. Guard** — Triggers the strategy:

```typescript
// JwtAuthGuard runs globally (APP_GUARD) and triggers JwtStrategy.validate()
// on every route not marked @Public()
```

**3. Flow:**

```
Request with "Authorization: Bearer <token>"
        │
        ▼
JwtAuthGuard triggers JwtStrategy
        │
        ▼
Strategy extracts token from header
        │
        ▼
Strategy verifies token signature and expiry
        │
        ▼
Strategy calls validate() with decoded payload
        │
        ▼
validate() loads user from database
        │
        ▼
User object attached to request.user
        │
        ▼
Controller can access via @CurrentUser()
```

---

## Database with TypeORM

### Setup

TypeORM is configured in `app.module.ts` using `TypeOrmModule.forRootAsync()` with a factory function that reads config from environment variables.

### Repository Pattern

Each module registers its entities and gets repository instances injected:

```typescript
// In module
@Module({
  imports: [TypeOrmModule.forFeature([Building, Unit])],
  ...
})

// In service
@Injectable()
export class BuildingsService {
  constructor(
    @InjectRepository(Building)
    private buildingsRepo: Repository<Building>,
  ) {}

  // Common operations:
  findAll()  → this.buildingsRepo.find({ where: ..., relations: [...] })
  findOne()  → this.buildingsRepo.findOne({ where: { id } })
  create()   → this.buildingsRepo.create(data) then .save(entity)
  update()   → this.buildingsRepo.update(id, data)
  delete()   → this.buildingsRepo.delete(id)
}
```

### Querying with Relations

```typescript
// Load a maintainer's buildings with their units and each unit's tenants
this.buildingsRepo.find({
  where: { maintainerId },
  relations: ['units', 'units.unitTenants', 'units.unitTenants.tenant'],
});
```

---

## Event-Driven Architecture

The `@nestjs/event-emitter` package enables modules to communicate without direct dependencies.

### Emitting Events

```typescript
// In RequestsService
this.eventEmitter.emit('request.created', {
  request: savedRequest,
  building: unit.building,
});
```

### Listening for Events

```typescript
// In NotificationsService
@OnEvent('request.created')
async handleRequestCreated(payload: { request; building }) {
  await this.createAndPush(
    building.maintainerId,
    'New Maintenance Request',
    `${request.title} — submitted by tenant`,
    NotificationType.NEW_REQUEST,
    request.id,
    'MaintenanceRequest',
  );
}
```

**Why events?** The Requests module doesn't need to know about the Notifications module. It just emits an event, and any module can listen and react. This makes the code more modular and easier to maintain.

### Events in this project

| Event                      | Emitted by        | Handled by            |
| -------------------------- | ----------------- | --------------------- |
| `request.created`          | RequestsService   | NotificationsService  |
| `request.statusUpdated`    | RequestsService   | NotificationsService  |
| `request.resolved`         | RequestsService   | NotificationsService  |
| `request.signoffCompleted` | RequestsService   | NotificationsService  |
| `schedule.proposed`        | RequestsService   | NotificationsService  |
| `schedule.accepted`        | RequestsService   | NotificationsService  |
| `schedule.counterProposed` | RequestsService   | NotificationsService  |
| `announcement.created`     | AnnouncementsService | NotificationsService |

---

## File Uploads

This project uses **Multer** with `memoryStorage` for handling file uploads, and **AWS S3** for storage.

### Controller Setup

```typescript
@Post()
@UseInterceptors(FilesInterceptor('photos', 10, { storage: memoryStorage() }))
create(
  @CurrentUser() user: User,
  @Body() dto: CreateRequestDto,
  @UploadedFiles() files: Express.Multer.File[],
) {
  return this.service.create(user, dto, files || []);
}
```

### Service Upload to S3

```typescript
for (const file of files) {
  const ext = path.extname(file.originalname);
  const key = `requests/${requestId}/photos/${uuidv4()}${ext}`;
  await this.s3Service.upload(key, file.buffer, file.mimetype);
  s3Keys.push(key);
}
```

### Streaming Downloads from S3

```typescript
@Get(':id/photos/:index')
async downloadPhoto(@Param('id') id: string, @Param('index') index: string, @Res() res: Response) {
  const { body, contentType } = await this.service.getFileStream(s3Key);
  res.set({ 'Content-Type': contentType });
  body.pipe(res);
}
```

### S3 Service (Global)

The `S3Service` is registered as a `@Global()` module and provides:
- `upload(key, buffer, contentType)` — Upload a file
- `getSignedUrl(key)` — Get a pre-signed URL
- `getObject(key)` — Stream a file (returns body + contentType)
- `delete(key)` — Delete a file

---

## Configuration Management

NestJS provides `@nestjs/config` for environment-based configuration:

```typescript
// In app.module.ts
ConfigModule.forRoot({ isGlobal: true })  // Makes ConfigService available everywhere

// In any service
@Injectable()
export class SomeService {
  constructor(private configService: ConfigService) {}

  getPort() {
    return this.configService.get<number>('PORT', 3000);
  }
}
```

Configuration files in `src/config/` export factory functions:

```typescript
// database.config.ts
export const databaseConfig = (configService: ConfigService) => ({
  type: 'postgres',
  host: configService.get('DB_HOST', 'localhost'),
  port: configService.get<number>('DB_PORT', 5432),
  // ...
});
```

---

## Application Bootstrap

The `main.ts` file is where the application starts:

```typescript
async function bootstrap() {
  // 1. Create the NestJS application
  const app = await NestFactory.create(AppModule);

  // 2. Set global prefix for all routes
  app.setGlobalPrefix('api');

  // 3. Apply global pipes (validation)
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }));

  // 4. Apply global interceptors (response wrapping)
  app.useGlobalInterceptors(new TransformInterceptor());

  // 5. Apply global filters (error formatting)
  app.useGlobalFilters(new HttpExceptionFilter());

  // 6. Enable CORS for frontend access
  app.enableCors();

  // 7. Start listening
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
```

This sets up the entire request processing pipeline before the application starts accepting connections.
