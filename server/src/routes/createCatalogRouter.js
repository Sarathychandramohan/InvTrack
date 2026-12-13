const express = require('express');
const validateCatalogRequest = require('../validators/validateCatalogRequest');
const {
  objectIdSchema,
} = require('../validators/catalog');
const { z } = require('zod');

const idParamsSchema = z.object({ id: objectIdSchema }).strict();
const writeRoles = ['Owner', 'Admin', 'Manager'];

function createCatalogRouter({
  controller,
  authenticate,
  authorizeRoles,
  createSchema,
  updateSchema,
  listQuerySchema,
}) {
  const router = express.Router();
  router.use(authenticate);
  router.get('/', validateCatalogRequest(listQuerySchema, 'query', 'validatedQuery'), controller.list);
  router.post(
    '/',
    authorizeRoles(...writeRoles),
    validateCatalogRequest(createSchema),
    controller.create,
  );
  router.get(
    '/:id',
    validateCatalogRequest(idParamsSchema, 'params', 'validatedParams'),
    controller.get,
  );
  router.patch(
    '/:id',
    authorizeRoles(...writeRoles),
    validateCatalogRequest(idParamsSchema, 'params', 'validatedParams'),
    validateCatalogRequest(updateSchema),
    controller.update,
  );
  router.delete(
    '/:id',
    authorizeRoles(...writeRoles),
    validateCatalogRequest(idParamsSchema, 'params', 'validatedParams'),
    controller.deactivate,
  );
  return router;
}

module.exports = { createCatalogRouter, writeRoles };
