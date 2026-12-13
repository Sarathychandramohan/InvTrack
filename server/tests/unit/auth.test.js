const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { registrationSchema, loginSchema } = require('../../src/validators/auth');
const { createAuthService } = require('../../src/services/authService');
const { createAuthenticate } = require('../../src/middleware/authenticate');
const authorizeRoles = require('../../src/middleware/authorizeRoles');
const { businessScopedFilter } = require('../../src/utils/businessScope');

function createModel(seed = []) {
  const records = [...seed];
  let nextId = records.length;
  return {
    records,
    async create(values) {
      const record = { _id: `id-${++nextId}`, status: 'active', ...values };
      records.push(record);
      return record;
    },
    findOne(filter) {
      const find = () => records.find((record) => Object.entries(filter)
        .every(([key, value]) => String(record[key]) === String(value))) || null;
      return {
        select: async () => find(),
        then: (resolve, reject) => Promise.resolve(find()).then(resolve, reject),
      };
    },
    async findById(id) {
      return records.find((record) => String(record._id) === String(id)) || null;
    },
    async deleteOne(filter) {
      const index = records.findIndex((record) => String(record._id) === String(filter._id));
      if (index !== -1) records.splice(index, 1);
    },
  };
}

function setupAuthService(overrides = {}) {
  const Business = createModel();
  const User = createModel();
  const Warehouse = createModel();
  const service = createAuthService({
    Business,
    User,
    Warehouse,
    bcrypt,
    jwt,
    jwtSecret: 'test-secret-that-is-long-enough-32-chars',
    tokenExpiresIn: '30m',
    ...overrides,
  });
  return { service, Business, User, Warehouse };
}

const registration = {
  name: 'Asha Rao',
  email: 'ASHA@example.test',
  password: 'correct-horse-battery-1',
  businessName: 'Example Foods',
};

test('registration creates a business, warehouse, and Owner with a hash only', async () => {
  const { service, Business, User, Warehouse } = setupAuthService();
  const input = registrationSchema.parse(registration);
  const result = await service.register(input);

  assert.equal(Business.records.length, 1);
  assert.equal(Warehouse.records.length, 1);
  assert.equal(User.records.length, 1);
  assert.equal(User.records[0].email, 'asha@example.test');
  assert.equal(User.records[0].role, 'Owner');
  assert.equal(String(User.records[0].businessId), String(Business.records[0]._id));
  assert.notEqual(User.records[0].passwordHash, registration.password);
  assert.equal(result.user.passwordHash, undefined);
  assert.ok(jwt.verify(result.token, 'test-secret-that-is-long-enough-32-chars').sub);
});

test('registration rejects duplicate email', async () => {
  const User = createModel([{ _id: 'existing', email: 'asha@example.test' }]);
  const { service, Business } = setupAuthService({ User });
  await assert.rejects(service.register(registrationSchema.parse(registration)), { status: 409 });
  assert.equal(Business.records.length, 0);
});

test('registration validation rejects invalid fields and client role or tenant values', () => {
  assert.equal(registrationSchema.safeParse({ ...registration, email: 'not-an-email' }).success, false);
  assert.equal(registrationSchema.safeParse({ ...registration, role: 'Owner' }).success, false);
  assert.equal(registrationSchema.safeParse({ ...registration, businessId: 'attacker' }).success, false);
  assert.equal(loginSchema.safeParse({ email: 'asha@example.test', password: '' }).success, false);
});

test('registration accepts a password exactly 72 UTF-8 bytes long', async () => {
  const boundaryPassword = 'a'.repeat(72);
  const input = registrationSchema.parse({ ...registration, password: boundaryPassword });
  const { service, Business, User } = setupAuthService();
  const result = await service.register(input);
  assert.equal(User.records.length, 1);
  assert.notEqual(User.records[0].passwordHash, boundaryPassword);
  assert.equal(result.user.passwordHash, undefined);
  const loginResult = await service.login({ email: input.email, password: boundaryPassword });
  assert.equal(loginResult.user.email, input.email);
  assert.equal(Business.records.length, 1);
});

test('registration rejects ASCII passwords over 72 bytes before hashing', async () => {
  const password = 'a'.repeat(73);
  assert.equal(registrationSchema.safeParse({ ...registration, password }).success, false);
  let hashCalled = false;
  const { service } = setupAuthService({
    bcrypt: { hash: async () => { hashCalled = true; throw new Error('hash must not run'); } },
  });
  await assert.rejects(service.register({ ...registration, password }), {
    status: 400,
    message: 'Password must not exceed 72 UTF-8 bytes',
  });
  assert.equal(hashCalled, false);
});

test('registration rejects multibyte passwords over 72 bytes below 72 characters', async () => {
  const password = 'é'.repeat(37);
  assert.ok(password.length < 72);
  assert.equal(Buffer.byteLength(password, 'utf8'), 74);
  assert.equal(registrationSchema.safeParse({ ...registration, password }).success, false);
  const { service } = setupAuthService();
  await assert.rejects(service.register({ ...registration, password }), {
    status: 400,
    message: 'Password must not exceed 72 UTF-8 bytes',
  });
});

test('login returns a token for valid credentials', async () => {
  const passwordHash = await bcrypt.hash(registration.password, 4);
  const Business = createModel([{ _id: 'business-1', name: 'Example Foods', status: 'active' }]);
  const User = createModel([{
    _id: 'user-1',
    name: registration.name,
    email: 'asha@example.test',
    passwordHash,
    businessId: 'business-1',
    role: 'Owner',
    status: 'active',
  }]);
  const { service } = setupAuthService({ Business, User });
  const result = await service.login(loginSchema.parse({ email: registration.email, password: registration.password }));
  assert.equal(result.user.email, 'asha@example.test');
  assert.equal(jwt.verify(result.token, 'test-secret-that-is-long-enough-32-chars').sub, 'user-1');
  assert.equal(result.user.passwordHash, undefined);
});

test('login rejects an incorrect password without disclosing account state', async () => {
  const passwordHash = await bcrypt.hash(registration.password, 4);
  const Business = createModel([{ _id: 'business-1', name: 'Example Foods', status: 'active' }]);
  const User = createModel([{
    _id: 'user-1', name: registration.name, email: 'asha@example.test', passwordHash,
    businessId: 'business-1', role: 'Owner', status: 'active',
  }]);
  const { service } = setupAuthService({ Business, User });
  await assert.rejects(service.login({ email: registration.email, password: 'wrong-password' }), {
    status: 401,
    message: 'Email or password is incorrect',
  });
});

test('login rejects oversized passwords before lookup or bcrypt comparison', async () => {
  const password = '\u00e9'.repeat(37);
  assert.equal(Buffer.byteLength(password, 'utf8'), 74);
  let lookupCalled = false;
  let compareCalled = false;
  const User = createModel();
  User.findOne = () => { lookupCalled = true; return null; };
  const { service } = setupAuthService({
    User,
    bcrypt: {
      hash: async () => 'unused',
      compare: async () => { compareCalled = true; return true; },
    },
  });
  await assert.rejects(service.login({ email: 'asha@example.test', password }), {
    status: 400,
    message: 'Password must not exceed 72 UTF-8 bytes',
  });
  assert.equal(lookupCalled, false);
  assert.equal(compareCalled, false);
});

test('authentication rejects missing, invalid, and expired bearer tokens', async () => {
  const User = createModel([{ _id: 'user-1', businessId: 'business-1', status: 'active' }]);
  const Business = createModel([{ _id: 'business-1', status: 'active' }]);
  const authenticate = createAuthenticate({
    User, Business, jwt, secret: 'test-secret-that-is-long-enough-32-chars',
  });

  async function invoke(token) {
    let forwarded;
    const req = { get: () => token ? `Bearer ${token}` : undefined };
    await authenticate(req, {}, (error) => { forwarded = error; });
    return forwarded;
  }

  assert.equal((await invoke()).status, 401);
  assert.equal((await invoke('not-a-token')).status, 401);
  const expired = jwt.sign({ sub: 'user-1' }, 'test-secret-that-is-long-enough-32-chars', { expiresIn: -1 });
  assert.equal((await invoke(expired)).status, 401);
});

test('authentication loads active user and business from the token subject', async () => {
  const User = createModel([{ _id: 'user-1', businessId: 'business-1', role: 'Manager', status: 'active' }]);
  const Business = createModel([{ _id: 'business-1', status: 'active' }]);
  const authenticate = createAuthenticate({
    User, Business, jwt, secret: 'test-secret-that-is-long-enough-32-chars',
  });
  const token = jwt.sign({ sub: 'user-1' }, 'test-secret-that-is-long-enough-32-chars', { expiresIn: '30m' });
  const req = { get: () => `Bearer ${token}` };
  let forwarded;
  await authenticate(req, {}, (error) => { forwarded = error; });
  assert.equal(forwarded, undefined);
  assert.equal(req.auth.businessId, 'business-1');
});

test('role middleware allows configured roles and rejects other roles', () => {
  const middleware = authorizeRoles('Owner', 'Admin');
  let called = false;
  middleware({ auth: { user: { role: 'Admin' } } }, {}, (error) => {
    assert.equal(error, undefined);
    called = true;
  });
  assert.equal(called, true);

  let denial;
  middleware({ auth: { user: { role: 'Staff' } } }, {}, (error) => { denial = error; });
  assert.equal(denial.status, 403);
});

test('business-scoped filters overwrite client-supplied businessId', () => {
  const authContext = { user: { _id: 'user-1' }, businessId: 'trusted-business' };
  const filter = businessScopedFilter(authContext, {
    businessId: 'attacker-business',
    status: 'active',
  });
  assert.deepEqual(filter, { businessId: 'trusted-business', status: 'active' });
  assert.throws(() => businessScopedFilter(null, {}), TypeError);
  assert.throws(() => businessScopedFilter({ user: {} }, {}), TypeError);
});

test('registration compensates for a warehouse creation failure', async () => {
  const Business = createModel();
  const User = createModel();
  const Warehouse = createModel();
  Warehouse.create = async () => { throw new Error('simulated write failure'); };
  const { service } = setupAuthService({ Business, User, Warehouse });
  await assert.rejects(service.register(registrationSchema.parse(registration)), { status: 500 });
  assert.equal(Business.records.length, 0);
  assert.equal(User.records.length, 0);
});
