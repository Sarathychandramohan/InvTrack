const { z } = require('zod');
const { isBcryptPasswordLengthValid, PASSWORD_LENGTH_ERROR } = require('../utils/passwordPolicy');

const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase());
const passwordSchema = z.string().min(12).max(128).refine(isBcryptPasswordLengthValid, {
  message: PASSWORD_LENGTH_ERROR,
});
const loginPasswordSchema = z.string().min(1).max(128).refine(isBcryptPasswordLengthValid, {
  message: PASSWORD_LENGTH_ERROR,
});

const registrationSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: emailSchema,
  password: passwordSchema,
  businessName: z.string().trim().min(1).max(120),
  businessContactEmail: emailSchema.optional(),
  businessContactPhone: z.string().trim().max(40).optional(),
  warehouseName: z.string().trim().min(1).max(120).default('Main Warehouse'),
}).strict();

const loginSchema = z.object({
  email: emailSchema,
  password: loginPasswordSchema,
}).strict();

module.exports = { registrationSchema, loginSchema };
