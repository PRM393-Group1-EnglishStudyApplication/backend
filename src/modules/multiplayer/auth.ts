import { verifyToken, clerkClient } from '@clerk/express';
import { env } from '../../config/env.js';
import { mapClerkUser, syncClerkUser, type ClerkUserLike } from '../auth/auth.service.js';
import { UserModel } from '../auth/model.js';
import { logger } from '../../config/logger.js';
import type { Socket } from 'socket.io';

export interface AuthenticatedSocket extends Socket {
  clerkUserId?: string;
  user?: any; // UserDocument type
}

// Handshake must stay fast: the Socket.IO client aborts slow connects and retries,
// so any external call here is capped instead of being awaited indefinitely.
const CLERK_FALLBACK_TIMEOUT_MS = 5000;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      timer.unref?.();
    }),
  ]);
}

export async function socketAuthMiddleware(
  socket: AuthenticatedSocket,
  next: (err?: Error) => void
): Promise<void> {
  const token = socket.handshake.auth?.token;

  if (!token) {
    logger.warn('Socket handshake authentication failed: No token provided');
    return next(new Error('Authentication failed: No token provided'));
  }

  const startedAt = Date.now();

  try {
    const payload = await verifyToken(token, {
      secretKey: env.clerk.secretKey,
      // Networkless verification when CLERK_JWT_KEY is configured (no JWKS fetch)
      ...(env.clerk.jwtKey ? { jwtKey: env.clerk.jwtKey } : {}),
    });

    const clerkUserId = payload.sub;
    if (!clerkUserId) {
      logger.warn('Socket handshake authentication failed: Token missing sub claim');
      return next(new Error('Authentication failed: Invalid token'));
    }

    // Retrieve user details from MongoDB using clerkUserId
    // User is already synced from HTTP auth middlewares
    let user = await UserModel.findOne({ clerk_user_id: clerkUserId });

    if (!user) {
      logger.info(`User ${clerkUserId} not found in DB, falling back to Clerk sync`);
      try {
        const clerkUser = (await withTimeout(
          clerkClient.users.getUser(clerkUserId),
          CLERK_FALLBACK_TIMEOUT_MS,
          'Clerk users.getUser'
        )) as ClerkUserLike;
        user = await syncClerkUser(mapClerkUser(clerkUser));
      } catch (err: any) {
        logger.error(`Failed to fetch user from Clerk for fallback: ${err.message}`);
        return next(new Error('Authentication failed: User not registered'));
      }
    }

    // Attach user information to socket
    socket.clerkUserId = clerkUserId;
    socket.user = user;

    logger.info(
      `Socket authenticated: ${user.full_name || user.email} (${clerkUserId}) in ${Date.now() - startedAt}ms`
    );
    next();
  } catch (error: any) {
    logger.error(`Socket handshake authentication error after ${Date.now() - startedAt}ms:`, error);
    next(new Error(`Authentication failed: ${error.message || 'Unknown error'}`));
  }
}
