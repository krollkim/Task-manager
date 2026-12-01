'use client';

import React, { createContext, useContext, useState } from 'react';
import { ChatMessage, PresenceUser } from '@/types/types';

/**
 * The chat's socket events, in socket.io-client's typed form (Socket<ServerToClientEvents, ClientToServerEvents>),
 * so they plug straight in once the chat server is wired. Names = what the client uses today; the old Express
 * server (server/) uses other ones (chat:message, chat:send, presence:*) — to settle with the chat decision.
 */
export interface ServerToClientEvents {
  message: (message: ChatMessage) => void;
  history: (messages: ChatMessage[]) => void;
  onlineUsers: (users: PresenceUser[]) => void;
  userOnline: (user: PresenceUser) => void;
  userOffline: (userId: string) => void;
}

export interface ClientToServerEvents {
  getHistory: (roomId: string) => void;
  message: (message: { room: string; text: string; senderName: string; senderId: string }) => void;
  'chat:convert': (request: { messageId: string; type: 'task' | 'note'; room: string }) => void;
}

interface SocketContextValue {
  onlineUsers: PresenceUser[];
  messages: ChatMessage[];
  sendMessage: (roomId: string, text: string) => void;
  convertMessage: (messageId: string, type: 'task' | 'note') => void;
  fetchHistory: (roomId: string) => Promise<void>;
  // Raw socket API — absent until the chat server is wired (chat deferred); consumers must feature-check
  on?: <E extends keyof ServerToClientEvents>(event: E, handler: ServerToClientEvents[E]) => void;
  off?: <E extends keyof ServerToClientEvents>(event: E, handler?: ServerToClientEvents[E]) => void;
  emit?: <E extends keyof ClientToServerEvents>(event: E, ...args: Parameters<ClientToServerEvents[E]>) => void;
}

const SocketContext = createContext<SocketContextValue | null>(null);

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [onlineUsers] = useState<PresenceUser[]>([]);
  const [messages] = useState<ChatMessage[]>([]);

  const sendMessage = () => {
    // Socket.io server implementation deferred to Phase 4
  };
  const convertMessage = () => {
    // Socket.io server implementation deferred to Phase 4
  };
  const fetchHistory = async () => {
    // Socket.io server implementation deferred to Phase 4
  };

  return (
    <SocketContext.Provider value={{ onlineUsers, messages, sendMessage, convertMessage, fetchHistory }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = (): SocketContextValue => {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used within a SocketProvider');
  return ctx;
};
