import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Request, Response, NextFunction } from "express";
import { pool } from "./db.js";

const jwksUrl = process.env.NEON_AUTH_JWKS_URL;
const authBaseUrl = process.env.NEON_AUTH_BASE_URL;
if (!jwksUrl || !authBaseUrl) {
  throw new Error("Neon Auth base URL and JWKS URL must be configured");
}
const authOrigin = new URL(authBaseUrl).origin;
const jwks = createRemoteJWKSet(new URL(jwksUrl));

export type StaffUser = {
  userId: string;
  clinicId: string;
  role: "owner" | "doctor" | "receptionist";
};

declare global {
  namespace Express {
    interface Request {
      staff?: StaffUser;
      authUserId?: string;
    }
  }
}

export async function requireIdentity(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.header("authorization");
    if (!header?.startsWith("Bearer ")) {
      return res.status(401).json({ error: "authentication_required" });
    }

    const { payload } = await jwtVerify(header.slice(7), jwks, {
      algorithms: ["EdDSA"],
      issuer: authOrigin,
      audience: authOrigin,
    });
    const userId = typeof payload.sub === "string" ? payload.sub : "";
    if (!userId) {
      return res.status(401).json({ error: "invalid_token" });
    }

    req.authUserId = userId;
    return next();
  } catch {
    return res.status(401).json({ error: "invalid_token" });
  }
}

export function requireStaff(req: Request, res: Response, next: NextFunction) {
  return requireIdentity(req, res, () => {
    void (async () => {
      try {
        const result = await pool.query(
          "SELECT user_id, clinic_id, role FROM public.staff WHERE user_id=$1 LIMIT 1",
          [req.authUserId]
        );
        if (!result.rows[0]) {
          return res.status(403).json({ error: "staff_access_denied" });
        }

        req.staff = {
          userId: req.authUserId!,
          clinicId: result.rows[0].clinic_id,
          role: result.rows[0].role,
        };
        return next();
      } catch (error) {
        return next(error);
      }
    })();
  });
}

export function requireRole(...roles: StaffUser["role"][]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.staff || !roles.includes(req.staff.role)) {
      return res.status(403).json({ error: "role_forbidden" });
    }
    return next();
  };
}
