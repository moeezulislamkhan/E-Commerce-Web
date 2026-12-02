const { validationResult } = require("express-validator");

function validate(chains) {
  return [
    ...chains,
    (req, res, next) => {
      const result = validationResult(req);
      if (result.isEmpty()) return next();

      const errors = result.array({ onlyFirstError: true }).map((error) => ({
        field: error.path || error.param || "request",
        message: error.msg
      }));

      return res.status(422).json({
        success: false,
        message: "Validation failed",
        errors
      });
    }
  ];
}

module.exports = validate;
