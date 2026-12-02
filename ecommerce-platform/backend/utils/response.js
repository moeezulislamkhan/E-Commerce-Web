function sendSuccess(res, data, message, status = 200) {
  const body = { success: true };
  if (data !== undefined) body.data = data;
  if (message) body.message = message;
  return res.status(status).json(body);
}

function sendError(res, status, message, code, errors) {
  const body = { success: false };
  if (message) body.message = message;
  if (errors) body.errors = errors;
  if (code && res.app && res.app.get("env") !== "production") body.code = code;
  return res.status(status).json(body);
}

module.exports = { sendSuccess, sendError };
