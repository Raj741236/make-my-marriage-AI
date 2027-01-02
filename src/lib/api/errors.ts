const errors = {
  EVENT_FORBIDDEN: [403, "You cannot perform this event action."],
  EVENT_NOT_FOUND: [404, "This event is unavailable."],
  TEMPLATE_NOT_FOUND: [404, "This ceremony template is unavailable."],
  TEMPLATE_CONFLICT: [
    409,
    "Refresh the template and check which ceremonies have already been added.",
  ],
  EVENT_CONFLICT: [
    409,
    "The event changed or this action is no longer available. Refresh the event.",
  ],
  EVENT_LINKED: [409, "Resolve linked records before deleting this event."],
  MEMBER_FORBIDDEN: [403, "You cannot perform this team action."],
  MEMBER_NOT_FOUND: [404, "This membership is unavailable."],
  OPERATION_NOT_FOUND: [404, "This operation is unavailable."],
  INVITE_UNAVAILABLE: [410, "This invitation is no longer available."],
  INVITE_EXPIRED: [410, "This invitation has expired."],
  INVITE_PENDING: [409, "Your invitation is awaiting approval."],
  INVITE_DELIVERY_PENDING: [503, "Invitation delivery is being confirmed."],
  INVITE_CONFLICT: [
    409,
    "This invitation conflicts with an existing invitation or membership.",
  ],
  INVITE_FORBIDDEN: [403, "You cannot perform this invitation action."],
  WEDDING_NOT_FOUND: [404, "No wedding was found for this account."],
  WEDDING_ALREADY_EXISTS: [409, "This account already belongs to a wedding."],
  RESET_LINK_UNAVAILABLE: [410, "Request a new password reset link."],
  MAIL_UNAVAILABLE: [503, "Email delivery is temporarily unavailable."],
  BAD_REQUEST: [400, "Send a valid JSON request."],
  FORBIDDEN: [403, "Request origin or required headers are invalid."],
  METHOD_NOT_ALLOWED: [405, "Method not allowed."],
  INVALID_CREDENTIALS: [401, "Incorrect email or password. Please try again."],
  SESSION_EXPIRED: [401, "Please log in again."],
  EMAIL_ALREADY_REGISTERED: [409, "An account with this email already exists."],
  PAYLOAD_TOO_LARGE: [413, "Request body exceeds the allowed size."],
  UNSUPPORTED_MEDIA_TYPE: [415, "Send application/json."],
  VALIDATION_ERROR: [422, "Please check your details."],
  RATE_LIMIT_EXCEEDED: [429, "Too many attempts. Try again later."],
  INTERNAL_SERVER_ERROR: [500, "Something went wrong. Please try again."],
  DATABASE_UNAVAILABLE: [503, "The database is temporarily unavailable."],
} as const;

export type ErrorCode = keyof typeof errors;
type Detail = { field: string; message: string };
type FailureCategory =
  "MODEL_VALIDATION" | "DATABASE_CONNECTION" | "DATABASE_NETWORK";

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: Detail[];
  readonly retryAfter?: number;
  readonly category?: FailureCategory;
  constructor(
    code: ErrorCode,
    options: {
      details?: Detail[];
      retryAfter?: number;
      category?: FailureCategory;
    } = {},
  ) {
    const [status, message] = errors[code];
    super(message);
    this.status = status;
    this.code = code;
    this.details = options.details;
    this.retryAfter = options.retryAfter;
    this.category = options.category;
  }
}
