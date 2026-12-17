import { body, checkExact, matchedData, validationResult } from 'express-validator'
import { ApiError } from './http.js'

export function validateBody(...rules) {
  return [
    (req, _res, next) => {
      if (!req.is('application/json')) return next(new ApiError(415, 'JSON_REQUIRED', 'Use application/json.'))
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return next(new ApiError(400, 'INVALID_INPUT', 'Request body must be a JSON object.'))
      }
      next()
    },
    checkExact(rules, { locations: ['body'], message: 'Unexpected request fields.' }),
    (req, _res, next) => {
      const errors = validationResult(req)
      if (!errors.isEmpty()) return next(new ApiError(400, 'INVALID_INPUT', 'Check the request fields.',
        errors.array({ onlyFirstError: true }).map(error => ({
          ...(error.type === 'field' && { field: error.path }), message: error.msg,
        }))
      ))
      req.validated = matchedData(req, { locations: ['body'] })
      next()
    },
  ]
}

export function emailField() {
  return body('email').isString().withMessage('Email is required.').bail().trim()
    .isLength({ max: 254 }).withMessage('Email is too long.').bail()
    .isEmail().withMessage('Enter a valid email address.').bail()
    .customSanitizer(value => value.toLowerCase())
}

export function passwordField(minimum) {
  return body('password').isString().withMessage('Password is required.').bail()
    .custom(value => Array.from(value).length >= minimum && Buffer.byteLength(value) <= 72 && !value.includes('\0'))
    .withMessage('Password must have at least ' + minimum + ' characters, at most 72 UTF-8 bytes, and no null characters.')
}
