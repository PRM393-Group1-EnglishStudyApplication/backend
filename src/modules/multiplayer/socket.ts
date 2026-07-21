import http from 'node:http';
import { Server } from 'socket.io';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { socketAuthMiddleware, type AuthenticatedSocket } from './auth.js';
import { MatchService } from './match.service.js';

let ioInstance: Server | null = null;

export function initMultiplayer(server: http.Server): Server {
  logger.info('Initializing Socket.IO multiplayer server');

  const io = new Server(server, {
    cors: {
      origin: env.nodeEnv === 'development' ? '*' : env.corsOrigin,
      credentials: true,
    },
    pingTimeout: 10000,
    pingInterval: 5000,
  });

  ioInstance = io;

  const namespace = io.of('/multiplayer');

  // MatchService must emit through the namespace: rooms/socket ids are
  // namespace-scoped, so events sent via the root Server never reach clients.
  MatchService.init(namespace);

  // Register authentication middleware for handshake
  namespace.use((socket, next) => {
    socketAuthMiddleware(socket as AuthenticatedSocket, next);
  });

  namespace.on('connection', (socket: AuthenticatedSocket) => {
    const userId = socket.user?._id.toString();
    const userName = socket.user?.full_name || socket.user?.email || 'Unknown';

    logger.info(`Socket connected in namespace: ${socket.id} (User: ${userName}, ID: ${userId})`);

    // Check if player is reconnecting to an active match
    const reconnected = MatchService.handleReconnect(socket);
    if (!reconnected) {
      logger.info(`User ${userName} connected fresh (no active reconnect needed)`);
    }

    // Client -> Server: Queue matchmaking
    socket.on('queue:join', () => {
      logger.info(`Socket ${socket.id} (User: ${userName}) requested queue:join`);
      MatchService.joinQueue(socket);
    });

    socket.on('queue:leave', () => {
      logger.info(`Socket ${socket.id} (User: ${userName}) requested queue:leave`);
      MatchService.leaveQueue(socket);
    });

    // Client -> Server: Private room creation
    socket.on('room:create', (_payload, callback) => {
      logger.info(`Socket ${socket.id} (User: ${userName}) requested room:create`);
      try {
        const roomCode = MatchService.createPrivateRoom(socket);
        if (typeof callback === 'function') {
          callback({ roomCode });
        }
      } catch (err: any) {
        logger.error('Error creating private room:', err);
        if (typeof callback === 'function') {
          callback({ error: err.message || 'Lỗi khi tạo phòng.' });
        }
      }
    });

    // Client -> Server: Join private room via code
    socket.on('room:join', (payload, callback) => {
      const code = payload?.roomCode;
      logger.info(`Socket ${socket.id} (User: ${userName}) requested room:join with code ${code}`);
      
      if (!code) {
        if (typeof callback === 'function') {
          callback({ ok: false, error: 'Thiếu mã phòng.' });
        }
        return;
      }

      try {
        const success = MatchService.joinPrivateRoom(socket, code);
        if (typeof callback === 'function') {
          if (success) {
            callback({ ok: true });
          } else {
            callback({ ok: false, error: 'Không thể vào phòng.' });
          }
        }
      } catch (err: any) {
        logger.error('Error joining private room:', err);
        if (typeof callback === 'function') {
          callback({ ok: false, error: err.message || 'Lỗi khi vào phòng.' });
        }
      }
    });

    // Client -> Server: Ready to start
    socket.on('player:ready', () => {
      logger.info(`Socket ${socket.id} (User: ${userName}) requested player:ready`);
      MatchService.readyPlayer(socket);
    });

    // Client -> Server: Submit quiz answer
    socket.on('answer:submit', (payload) => {
      logger.debug(`Socket ${socket.id} (User: ${userName}) submitted answer:`, payload);
      if (!payload || typeof payload.questionIndex !== 'number' || payload.answer === undefined) {
        socket.emit('match:error', { message: 'Đầu vào câu trả lời không hợp lệ.' });
        return;
      }
      MatchService.submitAnswer(socket, payload);
    });

    // Client -> Server: Manually leave room/match
    socket.on('room:leave', () => {
      logger.info(`Socket ${socket.id} (User: ${userName}) requested room:leave`);
      MatchService.leaveRoom(socket);
    });

    // Socket disconnection handling
    socket.on('disconnect', (reason) => {
      logger.info(`Socket disconnected: ${socket.id} (User: ${userName}). Reason: ${reason}`);
      MatchService.handleDisconnect(socket);
    });
  });

  return io;
}

export function closeMultiplayer(): Promise<void> {
  return new Promise((resolve) => {
    if (ioInstance) {
      logger.info('Closing Socket.IO multiplayer server');
      ioInstance.close(() => {
        logger.info('Socket.IO multiplayer server closed');
        resolve();
      });
    } else {
      resolve();
    }
  });
}
