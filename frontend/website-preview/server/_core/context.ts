import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { sdk } from "./sdk";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
  authToken?: string | null;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;
  const authHeader = opts.req.headers.authorization;
  const authToken =
    typeof authHeader === "string" && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim() || null
      : null;

  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (_error) {
    user = null;
  }

  // Explicit development-only preview opt-in; never active in production or tests.
  if (
    !user &&
    process.env.NODE_ENV === "development" &&
    process.env.ALLOW_DEV_PREVIEW === "true" &&
    opts.req.headers["x-dev-preview"] === "1"
  ) {
    user = {
      id: 0,
      openId: "dev_preview_user",
      name: "Dev Preview",
      email: "preview@localhost",
      loginMethod: "dev-preview",
      role: "user",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    } as User;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
    authToken,
  };
}
