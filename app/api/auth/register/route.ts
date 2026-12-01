import { successResponse, errorResponse } from "../../../../utils/response";
import { connectDB } from "../../../../lib/db";
import User from "../../../../models/User";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rateLimit, getClientIP } from "@/lib/rate-limit";
import { isSameOriginMutation } from "@/lib/auth";
import { apiError } from '@/utils/error-handler';

/*
    Register API

    Flow:

    1. Receive user data
    2. Validate input
    3. Rate limit (per IP, per email, per username)
    4. Check existing user
    5. Encrypt password
    6. Save user
*/

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,20}$/;

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  username: z.string().regex(USERNAME_REGEX, "Username must be 3-20 characters (letters, numbers, underscores)"),
  password: z.string().min(6),
});

// Rate limits: 20 registrations / 15 min per IP,
// 5 registrations / 15 min per email or username
// (slows enumeration/spam and repeat submissions).
const REGISTER_WINDOW_MS = 15 * 60 * 1000;
const REGISTER_IP_LIMIT = 20;
const REGISTER_ID_LIMIT = 5;

export async function POST(request: Request) {
  try {
    // CSRF: reject cross-origin registration attempts
    if (!isSameOriginMutation(request)) {
      return errorResponse("Forbidden", 403);
    }

    const body = await request.json();

    // Honeypot: bots fill hidden fields humans never see.
    if (typeof body?.website === "string" && body.website.trim() !== "") {
      return errorResponse("Invalid input");
    }

    const validation = registerSchema.safeParse(body);
    if (!validation.success) {
      return errorResponse("Invalid input");
    }
    const { name, email, username, password } = validation.data;

    const ip = getClientIP(request);
    const normalizedEmail = email.toLowerCase().trim();
    const normalizedUsername = username.toLowerCase();

    const ipAllowed = rateLimit(`register:ip:${ip}`, REGISTER_IP_LIMIT, REGISTER_WINDOW_MS);
    const emailAllowed = rateLimit(
      `register:email:${normalizedEmail}`,
      REGISTER_ID_LIMIT,
      REGISTER_WINDOW_MS,
    );
    const usernameAllowed = rateLimit(
      `register:username:${normalizedUsername}`,
      REGISTER_ID_LIMIT,
      REGISTER_WINDOW_MS,
    );

    if (!ipAllowed || !emailAllowed || !usernameAllowed) {
      return errorResponse("Too many requests", 429);
    }

    await connectDB();

    const existingUser = await User.findOne({
      $or: [{ email: normalizedEmail }, { username: normalizedUsername }],
    });

    if (existingUser) {
      const emailConflict =
        typeof existingUser.email === "string" &&
        existingUser.email.toLowerCase() === normalizedEmail;
      return errorResponse(
        emailConflict ? "Email already registered" : "Username already taken",
      );
    }

    const hashPassword = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      email: normalizedEmail,
      username: normalizedUsername,
      password: hashPassword,
    });
    return successResponse(
      { id: user._id, name: user.name, email: user.email },
      "Account Created Successfully",
    );
  } catch (error) {
    return apiError(error, 'Server error');
  }
}
