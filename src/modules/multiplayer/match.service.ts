import type { Namespace } from 'socket.io';
import { generatePracticePack } from '../practice/service.js';
import { isAnswerCorrect } from '../lessons/scoring.js';
import { awardXpAndCollectAchievements } from '../lessons/rewards.js';
import { MatchResultModel } from './model.js';
import { logger } from '../../config/logger.js';
import { toObjectId } from '../../utils/mongo.js';
// Configuration constants for XP rewards
const WIN_XP = 20;
const DRAW_XP = 10;
const LOSS_XP = 5;

export interface PlayerSession {
  userId: string;
  clerkUserId: string;
  fullName: string;
  avatarUrl: string;
  socketId: string;
  score: number;
  correctCount: number;
  isReady: boolean;
  isLocked: boolean;
  isConnected: boolean;
  earned_xp?: number;
}

export class Match {
  public matchId: string;
  public roomCode: string;
  public players: PlayerSession[] = [];
  public status: 'waiting' | 'ready' | 'playing' | 'intermission' | 'finished' = 'waiting';
  public questions: any[] = [];
  public currentQuestionIndex: number = -1;
  public isPrivate: boolean;
  
  // The /multiplayer namespace: rooms and socket ids are namespace-scoped,
  // so emitting via the root Server would broadcast into '/' where no
  // multiplayer client is connected.
  private io: Namespace;
  private questionTimeout: NodeJS.Timeout | null = null;
  private intermissionTimeout: NodeJS.Timeout | null = null;
  private reconnectTimers: Map<string, NodeJS.Timeout> = new Map();
  private maxDurationMs = 20000;
  private intermissionDurationMs = 3000;
  private endsAt: Date = new Date();
  private roomCleanupTimeout: NodeJS.Timeout | null = null;

  constructor(io: Namespace, matchId: string, roomCode: string, isPrivate: boolean) {
    this.io = io;
    this.matchId = matchId;
    this.roomCode = roomCode;
    this.isPrivate = isPrivate;

    // FR-4: Auto destroy empty/incomplete room after 5 minutes
    if (isPrivate) {
      this.resetRoomCleanupTimeout();
    }
  }

  private resetRoomCleanupTimeout() {
    if (this.roomCleanupTimeout) {
      clearTimeout(this.roomCleanupTimeout);
    }
    this.roomCleanupTimeout = setTimeout(() => {
      if (this.players.length < 2 && this.status === 'waiting') {
        logger.info(`Room ${this.roomCode} expired after 5 minutes without enough players`);
        this.emitToAll('match:error', { message: 'Phòng đã hết hạn do chờ quá lâu.' });
        MatchService.destroyMatch(this.roomCode);
      }
    }, 5 * 60 * 1000);
  }

  public addPlayer(player: PlayerSession): boolean {
    if (this.players.length >= 2) {
      return false;
    }
    this.players.push(player);
    if (this.isPrivate) {
      this.resetRoomCleanupTimeout();
    }
    return true;
  }

  public removePlayer(userId: string): void {
    this.players = this.players.filter((p) => p.userId !== userId);
    if (this.isPrivate) {
      this.resetRoomCleanupTimeout();
    }
  }

  public getPlayer(userId: string): PlayerSession | undefined {
    return this.players.find((p) => p.userId === userId);
  }

  public handlePlayerReady(userId: string): void {
    const player = this.getPlayer(userId);
    if (player) {
      player.isReady = true;
      logger.info(`Player ${player.fullName} is ready in room ${this.roomCode}`);
      
      this.emitToAll('room:updated', {
        roomCode: this.roomCode,
        players: this.players.map((p) => ({
          userId: p.userId,
          fullName: p.fullName,
          avatarUrl: p.avatarUrl,
          isReady: p.isReady,
        })),
      });

      // Start match when both players are ready
      if (this.players.length === 2 && this.players.every((p) => p.isReady)) {
        if (this.roomCleanupTimeout) {
          clearTimeout(this.roomCleanupTimeout);
        }
        this.startMatch();
      }
    }
  }

  private async startMatch(): Promise<void> {
    try {
      this.status = 'ready';
      logger.info(`Starting match ${this.matchId} in room ${this.roomCode}`);

      // GR-1: Get 10 questions using generatePracticePack()
      const pack = await generatePracticePack();
      
      // Edge Case: If total questions is less than 10, abort
      if (!pack || pack.length < 10) {
        logger.error(`Failed to generate 10 questions for room ${this.roomCode}. Pack size: ${pack?.length || 0}`);
        this.emitToAll('match:error', { message: 'Không đủ câu hỏi để tạo trận đấu. Vui lòng thử lại sau.' });
        MatchService.destroyMatch(this.roomCode);
        return;
      }

      this.questions = pack.slice(0, 10);

      this.emitToAll('match:started', {
        matchId: this.matchId,
        totalQuestions: 10,
        players: this.players.map((p) => ({
          userId: p.userId,
          fullName: p.fullName,
          avatarUrl: p.avatarUrl,
        })),
      });

      // Start the game loop after a short 2 seconds delay
      setTimeout(() => {
        this.sendNextQuestion();
      }, 2000);
    } catch (err: any) {
      logger.error(`Error starting match in room ${this.roomCode}:`, err);
      this.emitToAll('match:error', { message: 'Đã xảy ra lỗi khi khởi tạo trận đấu.' });
      MatchService.destroyMatch(this.roomCode);
    }
  }

  private stripQuestion(exercise: any) {
    // Strip correct_answer and options[].is_correct to prevent client side cheating (FR-6)
    const { correct_answer, ...exerciseRest } = exercise;
    const options = exercise.options?.map((opt: any) => {
      const { is_correct, ...optionRest } = opt;
      return optionRest;
    });
    return {
      ...exerciseRest,
      options,
    };
  }

  private sendNextQuestion(): void {
    if (this.status === 'finished') return;

    this.currentQuestionIndex += 1;

    if (this.currentQuestionIndex >= 10) {
      this.finishMatch('completed');
      return;
    }

    this.status = 'playing';
    
    // Reset player lock states
    for (const player of this.players) {
      player.isLocked = false;
    }

    const durationMs = this.maxDurationMs;
    this.endsAt = new Date(Date.now() + durationMs);

    const question = this.questions[this.currentQuestionIndex];
    const strippedQuestion = this.stripQuestion(question);

    this.emitToAll('question:next', {
      index: this.currentQuestionIndex,
      endsAt: this.endsAt.toISOString(),
      exercise: strippedQuestion,
    });

    // Set countdown timer
    if (this.questionTimeout) clearTimeout(this.questionTimeout);
    this.questionTimeout = setTimeout(() => {
      this.handleQuestionTimeout();
    }, durationMs);
  }

  public async submitAnswer(userId: string, questionIndex: number, answer: string): Promise<void> {
    if (this.status !== 'playing' || questionIndex !== this.currentQuestionIndex) {
      return;
    }

    const player = this.getPlayer(userId);
    if (!player || player.isLocked) {
      return;
    }

    const question = this.questions[this.currentQuestionIndex];

    // Evaluate correct option using DB configuration fallback
    const correctOption = question.options?.find((opt: any) => opt.is_correct);
    const correctAnswers = [
      question.correct_answer,
      correctOption?.option_text,
      correctOption?._id?.toString(),
    ].filter(Boolean);

    const isCorrect = isAnswerCorrect(answer, correctAnswers);

    if (isCorrect) {
      // GR-3: First correct answer wins the question, closing it immediately
      if (this.questionTimeout) clearTimeout(this.questionTimeout);
      
      player.score += 10;
      player.correctCount += 1;

      // Send ack to the winner
      this.emitToPlayer(userId, 'answer:ack', {
        questionIndex,
        correct: true,
      });

      // Send ack to the other player (they get locked out/losing notification)
      const opponent = this.players.find((p) => p.userId !== userId);
      if (opponent && !opponent.isLocked) {
        opponent.isLocked = true;
        this.emitToPlayer(opponent.userId, 'answer:ack', {
          questionIndex,
          correct: false,
        });
      }

      await this.closeQuestion(userId);
    } else {
      // GR-4: Wrong answer locks this player out, opponent can still answer
      player.isLocked = true;
      this.emitToPlayer(userId, 'answer:ack', {
        questionIndex,
        correct: false,
      });

      // If both players are now locked, close the question early
      if (this.players.every((p) => p.isLocked)) {
        if (this.questionTimeout) clearTimeout(this.questionTimeout);
        await this.closeQuestion(null);
      }
    }
  }

  private handleQuestionTimeout(): void {
    this.closeQuestion(null);
  }

  private async closeQuestion(scorerUserId: string | null): Promise<void> {
    this.status = 'intermission';

    const question = this.questions[this.currentQuestionIndex];
    const correctOption = question.options?.find((opt: any) => opt.is_correct);
    const displayAnswer = correctOption?.option_text || question.correct_answer || '';

    const scoresMap: Record<string, number> = {};
    for (const p of this.players) {
      scoresMap[p.userId] = p.score;
    }

    // GR-6: Emit question closed event with correct answer and updated scores
    this.emitToAll('question:closed', {
      index: this.currentQuestionIndex,
      correctAnswer: displayAnswer,
      scorerUserId,
      scores: scoresMap,
    });

    if (this.intermissionTimeout) clearTimeout(this.intermissionTimeout);
    this.intermissionTimeout = setTimeout(() => {
      this.sendNextQuestion();
    }, this.intermissionDurationMs);
  }

  public handlePlayerDisconnect(userId: string): void {
    const player = this.getPlayer(userId);
    if (!player) return;

    player.isConnected = false;
    logger.info(`Player ${player.fullName} disconnected from match in room ${this.roomCode}`);

    // Notify opponent of disconnection
    this.emitToOpponent(userId, 'opponent:left', { reason: 'disconnect' });

    // GR-9: Start 15-second grace period reconnect timer
    if (this.reconnectTimers.has(userId)) {
      clearTimeout(this.reconnectTimers.get(userId)!);
    }

    const timer = setTimeout(() => {
      logger.info(`Player ${player.fullName} failed to reconnect within grace period in room ${this.roomCode}`);
      this.finishMatch('opponent_left');
    }, 15000);

    this.reconnectTimers.set(userId, timer);
  }

  public handlePlayerReconnect(userId: string, newSocketId: string): void {
    const player = this.getPlayer(userId);
    if (!player) return;

    player.isConnected = true;
    player.socketId = newSocketId;
    logger.info(`Player ${player.fullName} reconnected to match in room ${this.roomCode}`);

    // Clear grace period timer
    if (this.reconnectTimers.has(userId)) {
      clearTimeout(this.reconnectTimers.get(userId)!);
      this.reconnectTimers.delete(userId);
    }

    // Notify opponent
    this.emitToOpponent(userId, 'room:updated', {
      roomCode: this.roomCode,
      players: this.players.map((p) => ({
        userId: p.userId,
        fullName: p.fullName,
        avatarUrl: p.avatarUrl,
        isConnected: p.isConnected,
      })),
    });

    const scoresMap: Record<string, number> = {};
    for (const p of this.players) {
      scoresMap[p.userId] = p.score;
    }

    // Send catch up payload
    const question = this.questions[this.currentQuestionIndex];
    this.emitToPlayer(userId, 'room:reconnected', {
      matchId: this.matchId,
      roomCode: this.roomCode,
      players: this.players.map((p) => ({
        userId: p.userId,
        fullName: p.fullName,
        avatarUrl: p.avatarUrl,
        isReady: p.isReady,
        isConnected: p.isConnected,
      })),
      status: this.status,
      currentQuestionIndex: this.currentQuestionIndex,
      endsAt: this.endsAt.toISOString(),
      exercise: this.status === 'playing' ? this.stripQuestion(question) : null,
      correctAnswer: this.status === 'intermission' ? (question.options?.find((opt: any) => opt.is_correct)?.option_text || question.correct_answer || '') : null,
      scores: scoresMap,
      isLocked: player.isLocked,
    });
  }

  public handlePlayerLeave(userId: string): void {
    logger.info(`Player ${userId} manually left room/match ${this.roomCode}`);
    if (this.status === 'waiting' || this.status === 'ready') {
      this.removePlayer(userId);
      this.emitToAll('room:updated', {
        roomCode: this.roomCode,
        players: this.players.map((p) => ({
          userId: p.userId,
          fullName: p.fullName,
          avatarUrl: p.avatarUrl,
          isReady: p.isReady,
        })),
      });

      if (this.players.length === 0) {
        MatchService.destroyMatch(this.roomCode);
      }
    } else if (this.status === 'playing' || this.status === 'intermission') {
      // If match is active, manual leave triggers immediate loss
      this.emitToOpponent(userId, 'opponent:left', { reason: 'leave' });
      this.finishMatch('opponent_left', userId);
    }
  }

  private async finishMatch(
    endedReason: 'completed' | 'opponent_left',
    leaverUserId?: string
  ): Promise<void> {
    if (this.status === 'finished') return;
    this.status = 'finished';

    logger.info(`Finishing match ${this.matchId} in room ${this.roomCode}. Reason: ${endedReason}`);

    // Clear timeouts
    if (this.questionTimeout) clearTimeout(this.questionTimeout);
    if (this.intermissionTimeout) clearTimeout(this.intermissionTimeout);
    for (const timer of this.reconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.reconnectTimers.clear();

    let winnerUserId: string | null = null;
    const scoresMap: Record<string, number> = {};
    const xpAwarded: Record<string, number> = {};

    if (endedReason === 'completed') {
      const p1 = this.players[0];
      const p2 = this.players[1];

      scoresMap[p1.userId] = p1.score;
      scoresMap[p2.userId] = p2.score;

      if (p1.score > p2.score) {
        winnerUserId = p1.userId;
        p1.earned_xp = WIN_XP;
        p2.earned_xp = LOSS_XP;
      } else if (p2.score > p1.score) {
        winnerUserId = p2.userId;
        p1.earned_xp = LOSS_XP;
        p2.earned_xp = WIN_XP;
      } else {
        // Draw
        winnerUserId = null;
        p1.earned_xp = DRAW_XP;
        p2.earned_xp = DRAW_XP;
      }
    } else {
      // Opponent left, remaining player wins. A manual quitter is still
      // connected at this point, so identify them by id, not by isConnected.
      const leavingPlayer = leaverUserId
        ? this.players.find((p) => p.userId === leaverUserId)
        : this.players.find((p) => !p.isConnected);
      const remainingPlayer = this.players.find((p) => p !== leavingPlayer);

      if (remainingPlayer) {
        winnerUserId = remainingPlayer.userId;
        remainingPlayer.earned_xp = WIN_XP;
        scoresMap[remainingPlayer.userId] = remainingPlayer.score;
      }
      if (leavingPlayer) {
        leavingPlayer.earned_xp = LOSS_XP;
        scoresMap[leavingPlayer.userId] = leavingPlayer.score;
      }
    }

    // Award XP and sync to DB
    for (const player of this.players) {
      try {
        const xp = player.earned_xp || LOSS_XP;
        xpAwarded[player.userId] = xp;
        await awardXpAndCollectAchievements(player.userId, xp);
      } catch (err) {
        logger.error(`Error awarding XP to player ${player.userId}:`, err);
      }
    }

    // Save MatchResult to DB
    try {
      await MatchResultModel.create({
        players: this.players.map((p) => ({
          user_id: toObjectId(p.userId),
          score: p.score,
          correct_count: p.correctCount,
          earned_xp: p.earned_xp || LOSS_XP,
        })),
        winner_user_id: winnerUserId ? toObjectId(winnerUserId) : null,
        total_questions: 10,
        ended_reason: endedReason,
        created_at: new Date(),
      });
    } catch (err) {
      logger.error('Error saving MatchResult document:', err);
    }

    // Emit match finished event
    this.emitToAll('match:finished', {
      scores: scoresMap,
      winnerUserId,
      xpAwarded,
    });

    // Cleanup match from memory
    setTimeout(() => {
      MatchService.destroyMatch(this.roomCode);
    }, 5000);
  }

  // Socket communication helpers
  private emitToAll(event: string, payload: any): void {
    this.io.to(this.roomCode).emit(event, payload);
  }

  private emitToPlayer(userId: string, event: string, payload: any): void {
    const player = this.getPlayer(userId);
    if (player && player.isConnected) {
      this.io.to(player.socketId).emit(event, payload);
    }
  }

  private emitToOpponent(userId: string, event: string, payload: any): void {
    const opponent = this.players.find((p) => p.userId !== userId);
    if (opponent && opponent.isConnected) {
      this.io.to(opponent.socketId).emit(event, payload);
    }
  }

  public destroy(): void {
    if (this.questionTimeout) clearTimeout(this.questionTimeout);
    if (this.intermissionTimeout) clearTimeout(this.intermissionTimeout);
    if (this.roomCleanupTimeout) clearTimeout(this.roomCleanupTimeout);
    for (const timer of this.reconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.reconnectTimers.clear();
  }
}

export class MatchService {
  private static io: Namespace;
  private static matches: Map<string, Match> = new Map(); // roomCode -> Match
  private static socketToRoom: Map<string, string> = new Map(); // socketId -> roomCode
  private static userToRoom: Map<string, string> = new Map(); // userId -> roomCode
  private static quickMatchQueue: PlayerSession[] = []; // Waiting players

  public static init(io: Namespace): void {
    this.io = io;
  }

  // Handle client matchmaking queue
  public static joinQueue(socket: any): void {
    const user = socket.user;
    if (!user) return;

    const userId = user._id.toString();

    // Prevent duplicate entry or joining while in active match
    if (this.userToRoom.has(userId)) {
      socket.emit('match:error', { message: 'Bạn đang ở trong một trận đấu.' });
      return;
    }

    if (this.quickMatchQueue.some((p) => p.userId === userId)) {
      socket.emit('match:error', { message: 'Bạn đã ở trong hàng đợi đấu nhanh.' });
      return;
    }

    const session: PlayerSession = {
      userId,
      clerkUserId: socket.clerkUserId,
      fullName: user.full_name || user.email,
      avatarUrl: user.avatar_url || '',
      socketId: socket.id,
      score: 0,
      correctCount: 0,
      isReady: false,
      isLocked: false,
      isConnected: true,
    };

    this.quickMatchQueue.push(session);
    logger.info(`User ${session.fullName} joined quick match queue. Queue size: ${this.quickMatchQueue.length}`);
    socket.emit('queue:joined', { message: 'Đã vào hàng đợi đấu nhanh.' });

    // Attempt pairing
    this.processQueue();
  }

  public static leaveQueue(socket: any): void {
    const user = socket.user;
    if (!user) return;
    const userId = user._id.toString();

    this.quickMatchQueue = this.quickMatchQueue.filter((p) => p.userId !== userId);
    logger.info(`User ${user.full_name} left quick match queue. Queue size: ${this.quickMatchQueue.length}`);
    socket.emit('queue:left', { message: 'Đã rời hàng đợi đấu nhanh.' });
  }

  private static processQueue(): void {
    if (this.quickMatchQueue.length >= 2) {
      const p1 = this.quickMatchQueue.shift()!;
      const p2 = this.quickMatchQueue.shift()!;

      // Create match
      const matchId = `match_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const roomCode = this.generateRoomCode();
      const match = new Match(this.io, matchId, roomCode, false);

      match.addPlayer(p1);
      match.addPlayer(p2);

      this.matches.set(roomCode, match);
      this.userToRoom.set(p1.userId, roomCode);
      this.userToRoom.set(p2.userId, roomCode);
      this.socketToRoom.set(p1.socketId, roomCode);
      this.socketToRoom.set(p2.socketId, roomCode);

      // Join sockets to room channel
      const s1 = this.io.sockets.get(p1.socketId);
      const s2 = this.io.sockets.get(p2.socketId);

      if (s1) s1.join(roomCode);
      if (s2) s2.join(roomCode);

      logger.info(`Paired players ${p1.fullName} and ${p2.fullName} in room ${roomCode}`);

      // Auto-ready for quick match matches
      match.handlePlayerReady(p1.userId);
      match.handlePlayerReady(p2.userId);
    }
  }

  // Create private match lobby
  public static createPrivateRoom(socket: any): string {
    const user = socket.user;
    const userId = user._id.toString();

    if (this.userToRoom.has(userId)) {
      socket.emit('match:error', { message: 'Bạn đang ở trong một trận đấu.' });
      return '';
    }

    const matchId = `match_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const roomCode = this.generateRoomCode();
    const match = new Match(this.io, matchId, roomCode, true);

    const session: PlayerSession = {
      userId,
      clerkUserId: socket.clerkUserId,
      fullName: user.full_name || user.email,
      avatarUrl: user.avatar_url || '',
      socketId: socket.id,
      score: 0,
      correctCount: 0,
      isReady: false,
      isLocked: false,
      isConnected: true,
    };

    match.addPlayer(session);
    this.matches.set(roomCode, match);
    this.userToRoom.set(userId, roomCode);
    this.socketToRoom.set(socket.id, roomCode);
    socket.join(roomCode);

    logger.info(`Private room created: ${roomCode} by ${session.fullName}`);
    return roomCode;
  }

  // Join private match lobby via roomCode
  public static joinPrivateRoom(socket: any, roomCode: string): boolean {
    const user = socket.user;
    const userId = user._id.toString();
    const cleanRoomCode = roomCode.toUpperCase().trim();

    if (this.userToRoom.has(userId)) {
      socket.emit('match:error', { message: 'Bạn đang ở trong một trận đấu.' });
      return false;
    }

    const match = this.matches.get(cleanRoomCode);
    if (!match) {
      socket.emit('match:error', { message: 'Phòng không tồn tại hoặc đã hết hạn.' });
      return false;
    }

    if (match.status !== 'waiting' || match.players.length >= 2) {
      socket.emit('match:error', { message: 'Phòng đã đầy hoặc đã bắt đầu.' });
      return false;
    }

    const session: PlayerSession = {
      userId,
      clerkUserId: socket.clerkUserId,
      fullName: user.full_name || user.email,
      avatarUrl: user.avatar_url || '',
      socketId: socket.id,
      score: 0,
      correctCount: 0,
      isReady: false,
      isLocked: false,
      isConnected: true,
    };

    match.addPlayer(session);
    this.userToRoom.set(userId, cleanRoomCode);
    this.socketToRoom.set(socket.id, cleanRoomCode);
    socket.join(cleanRoomCode);

    logger.info(`User ${session.fullName} joined private room ${cleanRoomCode}`);

    // Notify all players in room of change
    this.io.to(cleanRoomCode).emit('room:updated', {
      roomCode: cleanRoomCode,
      players: match.players.map((p) => ({
        userId: p.userId,
        fullName: p.fullName,
        avatarUrl: p.avatarUrl,
        isReady: p.isReady,
      })),
    });

    return true;
  }

  // Handle ready status for private matches
  public static readyPlayer(socket: any): void {
    const roomCode = this.socketToRoom.get(socket.id);
    if (!roomCode) return;

    const match = this.matches.get(roomCode);
    if (match && socket.user) {
      match.handlePlayerReady(socket.user._id.toString());
    }
  }

  // Handle active question answers
  public static submitAnswer(socket: any, payload: { matchId: string; questionIndex: number; answer: string }): void {
    const roomCode = this.socketToRoom.get(socket.id);
    if (!roomCode) return;

    const match = this.matches.get(roomCode);
    if (match && socket.user) {
      match.submitAnswer(socket.user._id.toString(), payload.questionIndex, payload.answer);
    }
  }

  // Manually leave room
  public static leaveRoom(socket: any): void {
    const roomCode = this.socketToRoom.get(socket.id);
    if (!roomCode) return;

    const match = this.matches.get(roomCode);
    if (match && socket.user) {
      const userId = socket.user._id.toString();
      match.handlePlayerLeave(userId);

      // Clean mappings
      this.userToRoom.delete(userId);
      this.socketToRoom.delete(socket.id);
      socket.leave(roomCode);
    }
  }

  // Manage disconnect and potential reconnect grace period
  public static handleDisconnect(socket: any): void {
    // Remove from quick match queue if present
    if (socket.user) {
      const userId = socket.user._id.toString();
      this.quickMatchQueue = this.quickMatchQueue.filter((p) => p.userId !== userId);
    }

    const roomCode = this.socketToRoom.get(socket.id);
    if (!roomCode) return;

    this.socketToRoom.delete(socket.id);

    const match = this.matches.get(roomCode);
    if (match && socket.user) {
      const userId = socket.user._id.toString();
      if (match.status === 'waiting' || match.status === 'ready') {
        // Pre-match lobby: a disconnect is just a leave. No grace period and
        // no forfeit-finish, otherwise the remaining player gets yanked into
        // a match result screen 15s later.
        match.handlePlayerLeave(userId);
        this.userToRoom.delete(userId);
      } else {
        match.handlePlayerDisconnect(userId);
      }
    }
  }

  // Attempt reconnect during grace period
  public static handleReconnect(socket: any): boolean {
    const user = socket.user;
    if (!user) return false;

    const userId = user._id.toString();
    const roomCode = this.userToRoom.get(userId);

    if (roomCode) {
      const match = this.matches.get(roomCode);
      if (match && match.status !== 'finished') {
        this.socketToRoom.set(socket.id, roomCode);
        socket.join(roomCode);
        match.handlePlayerReconnect(userId, socket.id);
        return true;
      }
    }
    return false;
  }

  public static destroyMatch(roomCode: string): void {
    const match = this.matches.get(roomCode);
    if (match) {
      logger.info(`Destroying match room ${roomCode}`);
      match.destroy();
      
      for (const p of match.players) {
        this.userToRoom.delete(p.userId);
      }
      this.matches.delete(roomCode);
    }
  }

  private static generateRoomCode(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    do {
      code = '';
      for (let i = 0; i < 6; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
      }
    } while (this.matches.has(code));
    return code;
  }

  public static getActiveMatchForUser(userId: string): Match | undefined {
    const roomCode = this.userToRoom.get(userId);
    if (roomCode) {
      return this.matches.get(roomCode);
    }
    return undefined;
  }
}
