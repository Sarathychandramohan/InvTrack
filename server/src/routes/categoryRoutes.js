const environment = require('../config/environment');
const Business = require('../models/Business');
const Category = require('../models/Category');
const User = require('../models/User');
const { createAuthenticate } = require('../middleware/authenticate');
const authorizeRoles = require('../middleware/authorizeRoles');
const createCategoryController = require('../controllers/categoryController');
const { createCategoryService } = require('../services/categoryService');
const { createCatalogRouter } = require('./createCatalogRouter');
const {
  categoryCreateSchema,
  categoryUpdateSchema,
  categoryListQuerySchema,
} = require('../validators/catalog');
const jwt = require('jsonwebtoken');

const service = createCategoryService({ CategoryModel: Category });
const controller = createCategoryController(service);
const router = createCatalogRouter({
  controller,
  authenticate: createAuthenticate({ User, Business, jwt, secret: environment.JWT_SECRET }),
  authorizeRoles,
  createSchema: categoryCreateSchema,
  updateSchema: categoryUpdateSchema,
  listQuerySchema: categoryListQuerySchema,
});

module.exports = router;
