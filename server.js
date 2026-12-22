/**
 * ChitChat - A Discord Alternative (Part 1: Node.js Server Setup)
 * 
 * Features included in Part 1:
 * - Express HTTP server with CORS and JSON parsing
 * - Socket.IO real-time WebSocket server
 * - In-memory data store for Users, Channels, and Messages
 * - REST API endpoints for initial data hydration (channels, history, health)
 * - Real-time events: joining channels, sending messages, typing indicators, presence
 * - Graceful error handling and shutdown logic
 * 
 * To run this server:
 * 1. npm init -y
 * 2. npm install express socket.io cors dotenv
 * 3. node server.js
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');

// Load environment variables if a .env file exists
try {
    require('dotenv').config();
} catch (err) {
    // dotenv is optional for initial setup
}

// Configuration
const PORT = process.env.PORT || 3001;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || '*';

// Initialize Express App and HTTP Server
const app = express();
const server = http.createServer(app);

// Initialize Socket.IO with CORS support
const io = new Server(server, {
    cors: {
        origin: CLIENT_ORIGIN,
        methods: ['GET', 'POST']
    }
});

// Middleware
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());
// Serve static frontend files (index.html, styles.css, app.js) from the same folder
app.use(express.static(__dirname));

// Request logging middleware
app.use((req, res, next) => {
    console.log(`[HTTP] ${new Date().toISOString()} - ${req.method} ${req.url}`);
    next();
});

// ==========================================
// In-Memory Data Store (Replace with DB later)
// ==========================================
const state = {
    channels: [
        { id: 'general', name: 'general', topic: 'General chit-chat for everyone' },
        { id: 'random', name: 'random', topic: 'Memes, links, and random thoughts' },
        { id: 'dev', name: 'development', topic: 'Building ChitChat together' }
    ],
    // Map of channelId -> Array of Message objects
    messages: {
        general: [
            {
                id: crypto.randomUUID(),
                channelId: 'general',
                author: { id: 'system', username: 'System' },
                content: 'Welcome to #general! This is the start of the ChitChat server.',
                timestamp: new Date().toISOString()
            }
        ],
        random: [],
        dev: []
    },
    // Map of dmId ("socketA:socketB" sorted) -> Array of Message objects
    directMessages: {},
    // Map of socketId -> User object
    onlineUsers: new Map()
};

function getDmId(socketIdA, socketIdB) {
    return [socketIdA, socketIdB].sort().join(':');
}

// ==========================================
// REST API Endpoints
// ==========================================

// Serve index.html on the root route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        uptime: process.uptime(),
        onlineCount: state.onlineUsers.size,
        timestamp: new Date().toISOString()
    });
});

// Get all available channels
app.get('/api/channels', (req, res) => {
    res.json({ channels: state.channels });
});

// Create a new channel
app.post('/api/channels', (req, res) => {
    try {
        const { name, topic = '' } = req.body;
        if (!name || typeof name !== 'string') {
            return res.status(400).json({ error: 'Channel name is required.' });
        }

        const id = name.toLowerCase().replace(/[^a-z0-9-]/g, '-');
        if (state.channels.some(c => c.id === id)) {
            return res.status(409).json({ error: 'Channel already exists.' });
        }

        const newChannel = { id, name: id, topic };
        state.channels.push(newChannel);
        state.messages[id] = [];

        // Notify all connected clients about the new channel
        io.emit('channel:created', newChannel);

        res.status(201).json(newChannel);
    } catch (error) {
        console.error('[API Error] Failed to create channel:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get message history for a specific channel
app.get('/api/channels/:channelId/messages', (req, res) => {
    const { channelId } = req.params;
    const channelMessages = state.messages[channelId];

    if (!channelMessages) {
        return res.status(404).json({ error: 'Channel not found.' });
    }

    res.json({ channelId, messages: channelMessages });
});

// Get currently online users
app.get('/api/users/online', (req, res) => {
    const users = Array.from(state.onlineUsers.values());
    res.json({ users });
});

// ==========================================
// Real-Time Socket.IO Event Handlers
// ==========================================
io.on('connection', (socket) => {
    console.log(`[Socket] Client connected: ${socket.id}`);

    // 1. User identification / Login
    socket.on('user:join', ({ username }) => {
        try {
            const cleanUsername = (username || `Guest_${socket.id.slice(0, 4)}`).trim();
            const user = {
                id: socket.id,
                username: cleanUsername,
                status: 'online',
                currentChannel: 'general',
                joinedAt: new Date().toISOString()
            };

            state.onlineUsers.set(socket.id, user);
            socket.join('general');

            // Confirm login to the user and send initial online user list
            socket.emit('user:joined', {
                user,
                channels: state.channels,
                onlineUsers: Array.from(state.onlineUsers.values())
            });

            // Broadcast updated presence to everyone else
            socket.broadcast.emit('presence:update', {
                type: 'join',
                user,
                onlineUsers: Array.from(state.onlineUsers.values())
            });

            console.log(`[Socket] ${cleanUsername} (${socket.id}) joined ChitChat.`);
        } catch (error) {
            console.error('[Socket Error] user:join:', error);
            socket.emit('error:message', { message: 'Failed to join server.' });
        }
    });

    // 2. Switching channels
    socket.on('channel:join', (channelId) => {
        const user = state.onlineUsers.get(socket.id);
        if (!user) return;

        if (!state.messages[channelId]) {
            return socket.emit('error:message', { message: `Channel #${channelId} does not exist.` });
        }

        // Leave previous channel room and join the new one
        if (user.currentChannel) {
            socket.leave(user.currentChannel);
        }
        user.currentChannel = channelId;
        socket.join(channelId);

        // Send recent messages for this channel
        socket.emit('channel:history', {
            channelId,
            messages: state.messages[channelId]
        });
    });

    // 3. Sending a chat message
    socket.on('message:send', ({ channelId, content }) => {
        try {
            const user = state.onlineUsers.get(socket.id);
            if (!user) {
                return socket.emit('error:message', { message: 'You must join before sending messages.' });
            }

            if (!content || !content.trim()) return;
            if (!state.messages[channelId]) {
                return socket.emit('error:message', { message: 'Invalid channel.' });
            }

            const message = {
                id: crypto.randomUUID(),
                channelId,
                author: {
                    id: user.id,
                    username: user.username
                },
                content: content.trim(),
                timestamp: new Date().toISOString()
            };

            // Store message in memory
            state.messages[channelId].push(message);

            // Keep memory bounded (last 200 messages per channel)
            if (state.messages[channelId].length > 200) {
                state.messages[channelId].shift();
            }

            // Broadcast message to everyone in the channel
            io.to(channelId).emit('message:new', message);
        } catch (error) {
            console.error('[Socket Error] message:send:', error);
            socket.emit('error:message', { message: 'Failed to send message.' });
        }
    });

    // 4. Typing indicators
    socket.on('typing:start', ({ channelId }) => {
        const user = state.onlineUsers.get(socket.id);
        if (!user || !channelId) return;
        socket.to(channelId).emit('typing:update', {
            channelId,
            user: { id: user.id, username: user.username },
            isTyping: true
        });
    });

    socket.on('typing:stop', ({ channelId }) => {
        const user = state.onlineUsers.get(socket.id);
        if (!user || !channelId) return;
        socket.to(channelId).emit('typing:update', {
            channelId,
            user: { id: user.id, username: user.username },
            isTyping: false
        });
    });

    // 4b. Private Messaging (Direct Messages)
    socket.on('dm:history', ({ targetSocketId }) => {
        const sender = state.onlineUsers.get(socket.id);
        if (!sender || !targetSocketId) return;

        const dmId = getDmId(socket.id, targetSocketId);
        socket.emit('dm:history', {
            targetSocketId,
            messages: state.directMessages[dmId] || []
        });
    });

    socket.on('dm:send', ({ targetSocketId, content }) => {
        try {
            const sender = state.onlineUsers.get(socket.id);
            const recipient = state.onlineUsers.get(targetSocketId);
            if (!sender || !recipient) {
                return socket.emit('error:message', { message: 'User is no longer online.' });
            }
            if (!content || !content.trim()) return;

            const dmId = getDmId(socket.id, targetSocketId);
            if (!state.directMessages[dmId]) {
                state.directMessages[dmId] = [];
            }

            const message = {
                id: crypto.randomUUID(),
                dmId,
                fromId: sender.id,
                toId: recipient.id,
                author: {
                    id: sender.id,
                    username: sender.username
                },
                content: content.trim(),
                timestamp: new Date().toISOString()
            };

            state.directMessages[dmId].push(message);
            if (state.directMessages[dmId].length > 200) {
                state.directMessages[dmId].shift();
            }

            // Send to both the recipient and the sender
            io.to(recipient.id).emit('dm:new', { message, peerId: sender.id });
            socket.emit('dm:new', { message, peerId: recipient.id });
        } catch (error) {
            console.error('[Socket Error] dm:send:', error);
            socket.emit('error:message', { message: 'Failed to send private message.' });
        }
    });

    // 5. Disconnect handling
    socket.on('disconnect', () => {
        const user = state.onlineUsers.get(socket.id);
        if (user) {
            state.onlineUsers.delete(socket.id);
            io.emit('presence:update', {
                type: 'leave',
                user,
                onlineUsers: Array.from(state.onlineUsers.values())
            });
            console.log(`[Socket] ${user.username} (${socket.id}) disconnected.`);
        } else {
            console.log(`[Socket] Client disconnected: ${socket.id}`);
        }
    });
});

// ==========================================
// Start Server & Graceful Shutdown
// ==========================================
server.listen(PORT, () => {
    console.log(`=========================================`);
    console.log(`  ChitChat Server running on port ${PORT}`);
    console.log(`  REST API: http://localhost:${PORT}/api/health`);
    console.log(`=========================================`);
});

process.on('SIGINT', () => {
    console.log('\n[Server] Shutting down gracefully...');
    io.close(() => {
        server.close(() => {
            console.log('[Server] Closed.');
            process.exit(0);
        });
    });
});
