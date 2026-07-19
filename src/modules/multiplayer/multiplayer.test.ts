import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Match, MatchService } from './match.service.js';

// Simple mock for the Socket.IO /multiplayer Namespace
const mockIo = {
  to: () => ({
    emit: () => {},
  }),
  sockets: {
    get: () => null,
  },
} as any;

describe('Multiplayer Room Management', () => {
  it('should initialize private room and generate 6-character uppercase alphanumeric code', () => {
    MatchService.init(mockIo);
    
    const mockSocket = {
      id: 'socket_1',
      user: {
        _id: { toString: () => 'user_1' },
        full_name: 'Test Student 1',
        email: 'student1@test.com',
      },
      join: () => {},
      emit: () => {},
    };

    const roomCode = MatchService.createPrivateRoom(mockSocket);
    assert.equal(roomCode.length, 6);
    assert.equal(roomCode, roomCode.toUpperCase());
    
    // Verify room is registered in active matches
    const activeMatch = MatchService.getActiveMatchForUser('user_1');
    assert.ok(activeMatch);
    assert.equal(activeMatch.roomCode, roomCode);
    assert.equal(activeMatch.isPrivate, true);

    // Clean up
    MatchService.destroyMatch(roomCode);
  });

  it('should not allow more than 2 players to join a match', () => {
    const match = new Match(mockIo, 'match_123', 'ROOM99', true);
    
    const p1 = {
      userId: 'user_1',
      clerkUserId: 'clerk_1',
      fullName: 'Player 1',
      avatarUrl: '',
      socketId: 'socket_1',
      score: 0,
      correctCount: 0,
      isReady: false,
      isLocked: false,
      isConnected: true,
    };

    const p2 = {
      userId: 'user_2',
      clerkUserId: 'clerk_2',
      fullName: 'Player 2',
      avatarUrl: '',
      socketId: 'socket_2',
      score: 0,
      correctCount: 0,
      isReady: false,
      isLocked: false,
      isConnected: true,
    };

    const p3 = {
      userId: 'user_3',
      clerkUserId: 'clerk_3',
      fullName: 'Player 3',
      avatarUrl: '',
      socketId: 'socket_3',
      score: 0,
      correctCount: 0,
      isReady: false,
      isLocked: false,
      isConnected: true,
    };

    assert.equal(match.addPlayer(p1), true);
    assert.equal(match.addPlayer(p2), true);
    // 3rd player should fail to join
    assert.equal(match.addPlayer(p3), false);
    
    match.destroy();
  });
});
