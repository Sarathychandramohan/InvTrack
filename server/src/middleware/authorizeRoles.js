function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.auth || !req.auth.user) {
      const error = new Error('Authentication required');
      error.status = 401;
      return next(error);
    }
    if (!allowedRoles.includes(req.auth.user.role)) {
      const error = new Error('Insufficient permissions');
      error.status = 403;
      return next(error);
    }
    return next();
  };
}

module.exports = authorizeRoles;
