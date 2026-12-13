const BCRYPT_MAX_PASSWORD_BYTES = 72;
const PASSWORD_LENGTH_ERROR = 'Password must not exceed 72 UTF-8 bytes';

function isBcryptPasswordLengthValid(password) {
  return typeof password === 'string'
    && Buffer.byteLength(password, 'utf8') <= BCRYPT_MAX_PASSWORD_BYTES;
}

module.exports = {
  BCRYPT_MAX_PASSWORD_BYTES,
  PASSWORD_LENGTH_ERROR,
  isBcryptPasswordLengthValid,
};
