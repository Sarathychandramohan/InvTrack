function createAuthenticate({ User, Business, jwt, secret }) {
  return async (req, res, next) => {
    const authorization = req.get('authorization') || '';
    const match = /^Bearer\s+(.+)$/i.exec(authorization);
    if (!match) {
      const error = new Error('Authentication required');
      error.status = 401;
      return next(error);
    }

    let payload;
    try {
      payload = jwt.verify(match[1], secret);
    } catch (cause) {
      const error = new Error('Invalid or expired authentication token');
      error.status = 401;
      return next(error);
    }

    if (typeof payload.sub !== 'string') {
      const error = new Error('Invalid or expired authentication token');
      error.status = 401;
      return next(error);
    }

    try {
      const user = await User.findById(payload.sub);
      if (!user || user.status !== 'active') {
        const error = new Error('Invalid or expired authentication token');
        error.status = 401;
        return next(error);
      }
      const business = await Business.findById(user.businessId);
      if (!business || business.status !== 'active') {
        const error = new Error('Invalid or expired authentication token');
        error.status = 401;
        return next(error);
      }

      req.auth = {
        user,
        business,
        businessId: String(user.businessId),
      };
      req.user = user;
      req.business = business;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = { createAuthenticate };
