function createCatalogController(service) {
  return {
    list: async (req, res) => {
      const result = await service.list(req.auth, req.validatedQuery);
      res.status(200).json(result);
    },
    get: async (req, res) => {
      const record = await service.get(req.auth, req.validatedParams.id);
      res.status(200).json({ data: record });
    },
    create: async (req, res) => {
      const record = await service.create(req.auth, req.validatedBody);
      res.status(201).json({ data: record });
    },
    update: async (req, res) => {
      const record = await service.update(req.auth, req.validatedParams.id, req.validatedBody);
      res.status(200).json({ data: record });
    },
    deactivate: async (req, res) => {
      const record = await service.deactivate(req.auth, req.validatedParams.id);
      res.status(200).json({ data: record });
    },
  };
}

module.exports = createCatalogController;
