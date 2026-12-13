const environment = require('../config/environment');
const Business = require('../models/Business');
const Supplier = require('../models/Supplier');
const User = require('../models/User');
const { createAuthenticate } = require('../middleware/authenticate');
const authorizeRoles = require('../middleware/authorizeRoles');
const createSupplierController = require('../controllers/supplierController');
const { createSupplierService } = require('../services/supplierService');
const { createCatalogRouter } = require('./createCatalogRouter');
const {
  supplierCreateSchema,
  supplierUpdateSchema,
  supplierListQuerySchema,
} = require('../validators/catalog');
const jwt = require('jsonwebtoken');

const service = createSupplierService({ SupplierModel: Supplier });
const controller = createSupplierController(service);
const router = createCatalogRouter({
  controller,
  authenticate: createAuthenticate({ User, Business, jwt, secret: environment.JWT_SECRET }),
  authorizeRoles,
  createSchema: supplierCreateSchema,
  updateSchema: supplierUpdateSchema,
  listQuerySchema: supplierListQuerySchema,
});

module.exports = router;
