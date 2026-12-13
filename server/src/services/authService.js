const { isBcryptPasswordLengthValid, PASSWORD_LENGTH_ERROR } = require('../utils/passwordPolicy');

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function safeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    businessId: String(user.businessId),
    role: user.role,
    status: user.status,
  };
}

function createAuthService({ Business, User, Warehouse, bcrypt, jwt, jwtSecret, tokenExpiresIn }) {
  async function issueToken(user) {
    return jwt.sign({ sub: String(user._id) }, jwtSecret, { expiresIn: tokenExpiresIn });
  }

  async function register(input) {
    if (!isBcryptPasswordLengthValid(input.password)) {
      throw httpError(400, PASSWORD_LENGTH_ERROR);
    }
    const normalizedEmail = input.email.trim().toLowerCase();
    if (await User.findOne({ email: normalizedEmail })) {
      throw httpError(409, 'An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const created = [];
    try {
      const business = await Business.create({
        name: input.businessName,
        contactEmail: input.businessContactEmail,
        contactPhone: input.businessContactPhone,
        status: 'active',
      });
      created.push([Business, business._id]);

      const warehouse = await Warehouse.create({
        businessId: business._id,
        name: input.warehouseName,
        status: 'active',
      });
      created.push([Warehouse, warehouse._id]);

      const user = await User.create({
        name: input.name,
        email: normalizedEmail,
        passwordHash,
        businessId: business._id,
        role: 'Owner',
        status: 'active',
      });
      created.push([User, user._id]);

      return { token: await issueToken(user), user: safeUser(user) };
    } catch (cause) {
      for (const [Model, id] of created.reverse()) {
        try {
          await Model.deleteOne({ _id: id });
        } catch (cleanupError) {
          console.error('Registration rollback failed:', cleanupError.message);
        }
      }
      if (cause && cause.code === 11000) {
        throw httpError(409, 'An account with this email already exists');
      }
      console.error('Registration failed:', cause && cause.message);
      throw httpError(500, 'Registration could not be completed');
    }
  }

  async function login(input) {
    if (!isBcryptPasswordLengthValid(input.password)) {
      throw httpError(400, PASSWORD_LENGTH_ERROR);
    }
    const email = input.email.trim().toLowerCase();
    const query = User.findOne({ email });
    const user = typeof query.select === 'function'
      ? await query.select('+passwordHash')
      : await query;
    if (!user || user.status !== 'active' || !(await bcrypt.compare(input.password, user.passwordHash))) {
      throw httpError(401, 'Email or password is incorrect');
    }
    const business = await Business.findById(user.businessId);
    if (!business || business.status !== 'active') {
      throw httpError(401, 'Email or password is incorrect');
    }
    return { token: await issueToken(user), user: safeUser(user) };
  }

  return { register, login };
}

module.exports = { createAuthService, safeUser };
