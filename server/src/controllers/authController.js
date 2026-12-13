function createAuthController(authService) {
  return {
    register: async (req, res) => {
      const result = await authService.register(req.validatedBody);
      res.set('Cache-Control', 'no-store');
      res.status(201).json(result);
    },
    login: async (req, res) => {
      const result = await authService.login(req.validatedBody);
      res.set('Cache-Control', 'no-store');
      res.status(200).json(result);
    },
    me: (req, res) => {
      const { user, business } = req.auth;
      res.status(200).json({
        user: {
          id: String(user._id),
          name: user.name,
          email: user.email,
          role: user.role,
          businessId: String(user.businessId),
        },
        business: { id: String(business._id), name: business.name, status: business.status },
      });
    },
    logout: (req, res) => {
      res.status(200).json({
        message: 'Logged out. Discard the bearer token; it remains valid until expiry.',
        tokenExpiresIn: req.app.locals.jwtExpiresIn,
      });
    },
  };
}

module.exports = createAuthController;
