export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

export function respond(res, data, status = 200) {
  return res.status(status).json({ data })
}

export function errorHandler(log) {
  return (error, req, res, next) => {
    if (res.headersSent) return next(error)
    let failure = error
    if (error.type === 'entity.parse.failed') failure = new ApiError(400, 'INVALID_JSON', 'Request body must be valid JSON.')
    if (error.type === 'entity.too.large') failure = new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds the size limit.')
    if (error.type === 'charset.unsupported' || error.type === 'encoding.unsupported') {
      failure = new ApiError(415, 'UNSUPPORTED_ENCODING', 'Request encoding is not supported.')
    }
    if (error.code === 11000) failure = new ApiError(409, 'EMAIL_EXISTS', 'An account already uses this email.')
    if (['ValidationError', 'CastError'].includes(error.name)) failure = new ApiError(400, 'INVALID_INPUT', 'Request contains invalid data.')
    if (!(failure instanceof ApiError)) {
      const unavailable = ['MongooseServerSelectionError', 'MongoServerSelectionError', 'MongoNetworkError', 'MongoNotConnectedError'].includes(error.name)
      log({ event: 'request_error', requestId: req.id, type: error.name || 'Error' })
      failure = unavailable ? new ApiError(503, 'DATABASE_UNAVAILABLE', 'Database unavailable.') :
        new ApiError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.')
    }
    return res.status(failure.status).json({
      error: { code: failure.code, message: failure.message, ...(failure.details && { details: failure.details }) },
      requestId: req.id,
    })
  }
}
