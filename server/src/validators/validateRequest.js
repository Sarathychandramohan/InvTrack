function validateRequest(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const error = new Error('Request validation failed');
      error.status = 400;
      error.details = result.error.issues.map(({ path, message }) => ({
        field: path.join('.'),
        message,
      }));
      next(error);
      return;
    }
    req.validatedBody = result.data;
    next();
  };
}

module.exports = validateRequest;
