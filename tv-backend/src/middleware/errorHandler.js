export function notFoundHandler(request, response) {
  response.status(404).json({
    error: "NOT_FOUND",
    message: `No route found for ${request.method} ${request.path}.`,
  });
}

export function errorHandler(error, request, response, _next) {
  console.error(error);

  const status =
    Number.isInteger(error.status) && error.status >= 400 && error.status < 600
      ? error.status
      : error.name === "ValidationError"
        ? 400
        : error.name === "CastError"
          ? 400
          : 500;

  response.status(status).json({
    error: status === 500 ? "INTERNAL_SERVER_ERROR" : "REQUEST_ERROR",
    message:
      status === 500
        ? "An unexpected server error occurred."
        : error.message,
  });
}
