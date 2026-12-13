const environment = require('../config/environment');
const Business = require('../models/Business');
const Category = require('../models/Category');
const Product = require('../models/Product');
const User = require('../models/User');
const { createAuthenticate } = require('../middleware/authenticate');
const authorizeRoles = require('../middleware/authorizeRoles');
const createProductController = require('../controllers/productController');
const { createProductService } = require('../services/productService');
const { createCatalogRouter } = require('./createCatalogRouter');
const {
  productCreateSchema,
  productUpdateSchema,
  productListQuerySchema,
} = require('../validators/catalog');
const jwt = require('jsonwebtoken');

const service = createProductService({ ProductModel: Product, CategoryModel: Category });
const controller = createProductController(service);
const router = createCatalogRouter({
  controller,
  authenticate: createAuthenticate({ User, Business, jwt, secret: environment.JWT_SECRET }),
  authorizeRoles,
  createSchema: productCreateSchema,
  updateSchema: productUpdateSchema,
  listQuerySchema: productListQuerySchema,
});

module.exports = router;
