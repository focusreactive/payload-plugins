export const ServerResponse = {
  success(data: unknown = null): Response {
    return Response.json({ data }, { status: 200 });
  },

  created(data: unknown = null): Response {
    return Response.json({ data }, { status: 201 });
  },

  accepted(message = "Request accepted"): Response {
    return Response.json({ message }, { status: 202 });
  },

  noContent(): Response {
    return new Response(null, { status: 204 });
  },

  badRequest(message = "Bad request", details?: unknown): Response {
    const body = details ? { message, details } : { message };
    return Response.json(body, { status: 400 });
  },

  unauthorized(message = "Unauthorized"): Response {
    return Response.json({ message }, { status: 401 });
  },

  forbidden(message = "Forbidden"): Response {
    return Response.json({ message }, { status: 403 });
  },

  notFound(message = "Resource not found"): Response {
    return Response.json({ message }, { status: 404 });
  },

  methodNotAllowed(message = "Method not allowed"): Response {
    return Response.json({ message }, { status: 405 });
  },

  payloadTooLarge(message = "Payload too large"): Response {
    return Response.json({ message }, { status: 413 });
  },

  unsupportedMediaType(message = "This route takes application/json"): Response {
    return Response.json({ message }, { status: 415 });
  },

  conflict(message = "Conflict"): Response {
    return Response.json({ message }, { status: 409 });
  },

  unprocessableEntity(message = "Unprocessable entity", details?: unknown): Response {
    const body = details ? { message, details } : { message };
    return Response.json(body, { status: 422 });
  },

  tooManyRequests(message = "Too many requests"): Response {
    return Response.json({ message }, { status: 429 });
  },

  internalServerError(message = "Internal server error"): Response {
    return Response.json({ message }, { status: 500 });
  },

  notImplemented(message = "Not implemented"): Response {
    return Response.json({ message }, { status: 501 });
  },

  badGateway(message = "Bad gateway"): Response {
    return Response.json({ message }, { status: 502 });
  },

  serviceUnavailable(message = "Service unavailable"): Response {
    return Response.json({ message }, { status: 503 });
  },

  gatewayTimeout(message = "Gateway timeout"): Response {
    return Response.json({ message }, { status: 504 });
  },

  validationError<D = unknown>(details: D[]): Response {
    return Response.json({ message: "Validation error", details }, { status: 400 });
  },

  invalidInput(field: string, message?: string): Response {
    const errorMessage = message || `Invalid value for field: ${field}`;
    return Response.json({ message: errorMessage, field }, { status: 400 });
  },

  missingRequiredField(field: string): Response {
    return Response.json({ message: `Missing required field: ${field}`, field }, { status: 400 });
  },

  custom(message: string, status: number, data?: unknown): Response {
    const body = data ? { message, data } : { message };
    return Response.json(body, { status });
  },
};
