const { z } = require('zod');

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid ID');
const nameSchema = z.string().trim().min(1).max(120);
const descriptionSchema = z.string().trim().max(500).optional();
const statusSchema = z.enum(['active', 'inactive']);
const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase());
const addressSchema = z.object({
  line1: z.string().trim().max(160).optional(),
  city: z.string().trim().max(100).optional(),
  region: z.string().trim().max(100).optional(),
  postalCode: z.string().trim().max(24).optional(),
  country: z.string().trim().max(80).optional(),
}).strict();

const categoryCreateSchema = z.object({
  name: nameSchema,
  description: descriptionSchema,
}).strict();

const categoryUpdateSchema = categoryCreateSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field must be provided' },
);

const productCreateSchema = z.object({
  sku: z.string().trim().min(1).max(64).transform((sku) => sku.toUpperCase()),
  name: nameSchema,
  description: descriptionSchema,
  categoryId: objectIdSchema.optional(),
  unitOfMeasure: z.string().trim().min(1).max(32),
}).strict();

const productUpdateSchema = productCreateSchema.partial().extend({
  categoryId: objectIdSchema.nullable().optional(),
}).refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field must be provided' },
);

const supplierCreateSchema = z.object({
  name: nameSchema,
  contactName: z.string().trim().max(120).optional(),
  email: emailSchema.optional(),
  phone: z.string().trim().max(40).optional(),
  address: addressSchema.optional(),
}).strict();

const supplierUpdateSchema = supplierCreateSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: 'At least one field must be provided' },
);

function paginationSchema(sortFields) {
  return z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).default(20).transform((limit) => Math.min(limit, 100)),
    sortBy: z.enum(sortFields).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
    status: statusSchema.optional(),
    q: z.string().trim().min(1).max(100).optional(),
  }).strict();
}

const categoryListQuerySchema = paginationSchema(['name', 'createdAt', 'updatedAt']);
const productListQuerySchema = paginationSchema(['name', 'sku', 'createdAt', 'updatedAt'])
  .extend({ categoryId: objectIdSchema.optional() }).strict();
const supplierListQuerySchema = paginationSchema(['name', 'createdAt', 'updatedAt']);

module.exports = {
  objectIdSchema,
  categoryCreateSchema,
  categoryUpdateSchema,
  categoryListQuerySchema,
  productCreateSchema,
  productUpdateSchema,
  productListQuerySchema,
  supplierCreateSchema,
  supplierUpdateSchema,
  supplierListQuerySchema,
};
