import { ApiError } from '../http.js'

export const sports = ['Cricket', 'Football', 'Badminton', 'Basketball', 'Volleyball', 'Esports', 'Chess']
export function fail(status, code, message) { throw new ApiError(status, code, message) }
export function invalid(message) { fail(400, 'INVALID_INPUT', message) }
export function forbidden() { fail(403, 'FORBIDDEN', 'You do not have permission for this action.') }
export function missing(resource) { fail(404, 'NOT_FOUND', resource + ' not found.') }
export function conflict(message) { fail(409, 'CONFLICT', message) }
export const uid = req => String(req.auth.user._id)
export const same = (a, b) => String(a) === String(b)
export function id(value) {
  if (typeof value !== 'string' || !/^[a-f0-9]{24}$/i.test(value)) invalid('A valid resource ID is required.')
  return value.toLowerCase()
}
export function object(value, keys) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype ||
      Object.keys(value).some(key => !keys.includes(key))) invalid('An object with supported fields is required.')
  return value
}
export function text(value, label, max, min = 1) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) invalid('Invalid ' + label + '.')
  return value.trim()
}
export function choice(value, values, label) {
  if (!values.includes(value)) invalid('Invalid ' + label + '.')
  return value
}
export function number(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) invalid('Invalid ' + label + '.')
  return value
}
export function paging(query, keys = []) {
  if (Object.keys(query).some(key => ![...keys, 'page', 'limit'].includes(key))) invalid('Unsupported query parameter.')
  const read = (key, fallback, max) => {
    const value = query[key]
    if (value === undefined) return fallback
    if (typeof value !== 'string' || !/^\d+$/.test(value)) invalid('Invalid ' + key + '.')
    return number(Number(value), 1, max, key)
  }
  return { page: read('page', 1, 1000), limit: read('limit', 20, 100) }
}
export async function list(Model, filter, params, sort = { createdAt: -1, _id: -1 }, projection) {
  const { page, limit } = params
  const [items, total] = await Promise.all([
    Model.find(filter, projection).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    Model.countDocuments(filter),
  ])
  return { items, page, limit, total }
}
export function optionalAuth(authenticate) {
  return (req, res, next) => req.get('Authorization') ? authenticate(req, res, next) : next()
}
export function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }
