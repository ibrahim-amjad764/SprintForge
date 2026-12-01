import { connectDB } from "../../../../lib/db";
import User from "../../../../models/User";
import bcrypt from "bcryptjs";
import { createToken, buildAuthCookie, isSameOriginMutation } from "../../../../lib/auth";
import { errorResponse, successResponse } from "../../../../utils/response";
import {
  rateLimit,
  hitRateLimit,
  peekRateLimit,
  resetRateLimit,
  getClientIP,
} from "@/lib/rate-limit";
import { apiError } from '@/utils/error-handler';

// Volumetric limits: 30 attempts / 15 min per IP,
// 10 attempts / 15 min per identifier (credential-stuffing protection).
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_IP_LIMIT = 30;
const LOGIN_ID_LIMIT = 10;

// Failure lockout: 3 consecutive bad credentials from the same
// IP + identifier pair blocks further attempts for 15 minutes.
// Keyed server-side so the client cannot reset or bypass it.
const LOGIN_FAIL_LIMIT = 3;
const LOGIN_FAIL_WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_MESSAGE = "Too many attempts. Please try again later.";

const SESSION_MAX_AGE = 604800; // 7 days

export async function POST(request: Request) {
  try {
    // CSRF: reject cross-origin login attempts
    if (!isSameOriginMutation(request)) {
      return errorResponse("Forbidden", 403);
    }

    const body = await request.json();
    // `email` accepts an email address OR a username.
    const { email, password } = body ?? {};

    if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
      return errorResponse("Invalid credentials");
    }

    const ip = getClientIP(request);
    const identifier = email.toLowerCase().trim();
    const failKey = `loginfail:${ip}:${identifier}`;

    // Lockout check runs before any DB work — a blocked pair gets the
    // explicit warning regardless of volumetric counters.
    if (peekRateLimit(failKey, LOGIN_FAIL_WINDOW_MS) >= LOGIN_FAIL_LIMIT) {
      return errorResponse(LOCKOUT_MESSAGE, 429, "TOO_MANY_ATTEMPTS");
    }

    const ipAllowed = rateLimit(`login:ip:${ip}`, LOGIN_IP_LIMIT, LOGIN_WINDOW_MS);
    const idAllowed = rateLimit(
      `login:email:${identifier}`,
      LOGIN_ID_LIMIT,
      LOGIN_WINDOW_MS,
    );

    if (!ipAllowed || !idAllowed) {
      return errorResponse("Too many requests", 429);
    }

    await connectDB();

    // '@' unambiguously marks an email; anything else is a username.
    const isEmail = identifier.includes("@");
    const user = await User.findOne(
      isEmail ? { email: identifier } : { username: identifier },
    );

    const recordFailure = () => {
      hitRateLimit(failKey, LOGIN_FAIL_WINDOW_MS);
      return errorResponse("Invalid credentials");
    };

    if (!user) {
      return recordFailure();
    }

    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return recordFailure();
    }

    // Successful login clears the failure counter for this pair.
    resetRateLimit(failKey);

    const token = await createToken(
      user._id.toString(),
      user.role,
      user.tokenVersion ?? 0,
    );
    const response = successResponse(
      {
        id: user._id,
        name: user.name,
        email: user.email,
      },
      "Login successful",
    );

    response.headers.append("Set-Cookie", buildAuthCookie(token, SESSION_MAX_AGE));
    return response;
  } catch (error) {
    return apiError(error, 'Server error');
  }
}
