import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
    getAuth,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    updateProfile,
    signInWithPopup,
    GoogleAuthProvider,
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";

// Your Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyDVxcNNmGrFSer05stnh3IT4sIOirPJAxQ",
    authDomain: "pokipoki-world.firebaseapp.com",
    databaseURL: "https://pokipoki-world-default-rtdb.firebaseio.com",
    projectId: "pokipoki-world",
    storageBucket: "pokipoki-world.firebasestorage.app",
    messagingSenderId: "206191017514",
    appId: "1:206191017514:web:0ab28f7788790eec3a4d53",
    measurementId: "G-M9LNQ5M8RR"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

// DOM Elements
const authCard = document.getElementById("auth-card");
const authWrapper = document.querySelector(".auth-wrapper");
const chatApp = document.getElementById("chat-app");
const authForm = document.getElementById("auth-form");
const authTitle = document.getElementById("auth-title");
const authSubtitle = document.getElementById("auth-subtitle");
const usernameGroup = document.getElementById("username-group");
const usernameInput = document.getElementById("username");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const submitBtn = document.getElementById("submit-btn");
const submitBtnText = submitBtn.querySelector(".btn-text");
const submitSpinner = submitBtn.querySelector(".spinner");
const googleBtn = document.getElementById("google-btn");
const togglePrompt = document.getElementById("toggle-prompt");
const toggleModeBtn = document.getElementById("toggle-mode-btn");
const statusBanner = document.getElementById("status-banner");
const logoutBtn = document.getElementById("logout-btn");

// User Dashboard / Bar Elements
const userAvatar = document.getElementById("user-avatar");
const userName = document.getElementById("user-name");

// Chat UI Elements
const dmHomeBtn = document.getElementById("dm-home-btn");
const serverHqBtn = document.getElementById("server-hq-btn");
const sidebarTitleEl = document.getElementById("sidebar-title");
const sidebarSectionLabelEl = document.getElementById("sidebar-section-label");
const channelListEl = document.getElementById("channel-list");
const dmSidebarListEl = document.getElementById("dm-sidebar-list");
const currentChannelNameEl = document.getElementById("current-channel-name");
const currentChannelTopicEl = document.getElementById("current-channel-topic");
const messagesContainer = document.getElementById("messages-container");
const messageForm = document.getElementById("message-form");
const messageInput = document.getElementById("message-input");
const typingIndicator = document.getElementById("typing-indicator");
const onlineUsersList = document.getElementById("online-users-list");
const onlineCountEl = document.getElementById("online-count");
const addChannelBtn = document.getElementById("add-channel-btn");
const newChannelForm = document.getElementById("new-channel-form");
const newChannelInput = document.getElementById("new-channel-input");
const cancelChannelBtn = document.getElementById("cancel-channel-btn");

let isSignupMode = false;
let socket = null;
let channels = [];
let onlineUsers = [];
let activeChannelId = "general";
let activeDmUser = null; // { id, username } when viewing a DM
let isDmView = false;
const unreadDms = new Set(); // socketIds with unread DMs
let typingTimeout = null;
const typingUsers = new Set();

/**
 * Show an error or success message in the status banner.
 */
function showMessage(message, type = "error") {
    statusBanner.textContent = message;
    statusBanner.className = `status-banner ${type}`;
}

function clearMessage() {
    statusBanner.textContent = "";
    statusBanner.className = "status-banner hidden";
}

function setLoading(loading) {
    submitBtn.disabled = loading;
    googleBtn.disabled = loading;
    submitSpinner.classList.toggle("hidden", !loading);
    submitBtnText.textContent = loading
        ? (isSignupMode ? "Creating account..." : "Logging in...")
        : (isSignupMode ? "Sign Up" : "Log In");
}

/**
 * Map Firebase error codes to user-friendly messages.
 */
function formatAuthError(error) {
    switch (error.code) {
        case "auth/invalid-email":
            return "Please enter a valid email address.";
        case "auth/user-not-found":
        case "auth/wrong-password":
        case "auth/invalid-credential":
            return "Incorrect email or password.";
        case "auth/email-already-in-use":
            return "An account with this email already exists.";
        case "auth/weak-password":
            return "Password should be at least 6 characters.";
        case "auth/popup-closed-by-user":
            return "Sign-in popup was closed before completing.";
        default:
            return error.message || "Authentication failed. Please try again.";
    }
}

// Toggle between Login and Signup modes
toggleModeBtn.addEventListener("click", () => {
    isSignupMode = !isSignupMode;
    clearMessage();

    if (isSignupMode) {
        authTitle.textContent = "Create an account";
        authSubtitle.textContent = "Join ChitChat and start talking with friends.";
        usernameGroup.classList.remove("hidden");
        passwordInput.setAttribute("autocomplete", "new-password");
        submitBtnText.textContent = "Sign Up";
        togglePrompt.textContent = "Already have an account?";
        toggleModeBtn.textContent = "Log In";
    } else {
        authTitle.textContent = "Welcome back!";
        authSubtitle.textContent = "We're so excited to see you again on ChitChat.";
        usernameGroup.classList.add("hidden");
        passwordInput.setAttribute("autocomplete", "current-password");
        submitBtnText.textContent = "Log In";
        togglePrompt.textContent = "Need an account?";
        toggleModeBtn.textContent = "Register";
    }
});

// Handle Email/Password Login or Signup
authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearMessage();

    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const displayName = usernameInput.value.trim();

    if (!email || !password) {
        showMessage("Please fill in both email and password.");
        return;
    }

    setLoading(true);
    try {
        if (isSignupMode) {
            const cred = await createUserWithEmailAndPassword(auth, email, password);
            if (displayName) {
                await updateProfile(cred.user, { displayName });
            }
            showMessage("Account created! Signing you in...", "success");
        } else {
            await signInWithEmailAndPassword(auth, email, password);
        }
    } catch (error) {
        showMessage(formatAuthError(error), "error");
    } finally {
        setLoading(false);
    }
});

// Handle Google Sign-In
googleBtn.addEventListener("click", async () => {
    clearMessage();
    setLoading(true);
    try {
        await signInWithPopup(auth, googleProvider);
    } catch (error) {
        showMessage(formatAuthError(error), "error");
    } finally {
        setLoading(false);
    }
});

// Handle Sign Out
logoutBtn.addEventListener("click", async () => {
    try {
        if (socket) {
            socket.disconnect();
            socket = null;
        }
        await signOut(auth);
        authForm.reset();
        clearMessage();
    } catch (error) {
        showMessage("Failed to log out. Please try again.", "error");
    }
});

// ==========================================
// Chat UI Rendering & Socket.IO Logic
// ==========================================
function renderChannels() {
    channelListEl.innerHTML = "";
    channels.forEach((channel) => {
        const li = document.createElement("li");
        const isActive = !activeDmUser && channel.id === activeChannelId;
        li.className = `channel-item ${isActive ? "active" : ""}`;
        li.innerHTML = `<span>#</span> <span>${channel.name}</span>`;
        li.addEventListener("click", () => switchChannel(channel.id));
        channelListEl.appendChild(li);
    });
}

function renderDmSidebar() {
    dmSidebarListEl.innerHTML = "";
    const peers = onlineUsers.filter((u) => !socket || u.id !== socket.id);
    if (peers.length === 0) {
        const empty = document.createElement("li");
        empty.className = "dm-empty-state";
        empty.textContent = "No other users online right now.";
        dmSidebarListEl.appendChild(empty);
        return;
    }

    peers.forEach((u) => {
        const isActive = activeDmUser && activeDmUser.id === u.id;
        const hasUnread = unreadDms.has(u.id);

        const li = document.createElement("li");
        li.className = `channel-item ${isActive ? "active" : ""}`;
        li.innerHTML = `
            <span class="member-dot"></span>
            <span class="member-name">${escapeHtml(u.username)}</span>
            ${hasUnread ? '<span class="unread-badge" title="New private message"></span>' : ""}
        `;
        li.addEventListener("click", () => openDirectMessage(u));
        dmSidebarListEl.appendChild(li);
    });
}

function setSidebarView(dmMode) {
    isDmView = dmMode;
    dmHomeBtn.classList.toggle("active", dmMode);
    serverHqBtn.classList.toggle("active", !dmMode);

    if (dmMode) {
        sidebarTitleEl.textContent = "Direct Messages";
        sidebarSectionLabelEl.textContent = "CONVERSATIONS";
        addChannelBtn.classList.add("hidden");
        newChannelForm.classList.add("hidden");
        channelListEl.classList.add("hidden");
        dmSidebarListEl.classList.remove("hidden");
        renderDmSidebar();
    } else {
        sidebarTitleEl.textContent = "ChitChat HQ";
        sidebarSectionLabelEl.textContent = "TEXT CHANNELS";
        addChannelBtn.classList.remove("hidden");
        channelListEl.classList.remove("hidden");
        dmSidebarListEl.classList.add("hidden");
        renderChannels();
    }
}

function renderOnlineUsers(users) {
    onlineUsers = users || [];
    onlineCountEl.textContent = onlineUsers.length;
    onlineUsersList.innerHTML = "";
    onlineUsers.forEach((u) => {
        const isMe = socket && u.id === socket.id;
        const isActive = activeDmUser && activeDmUser.id === u.id;
        const hasUnread = unreadDms.has(u.id);

        const li = document.createElement("li");
        li.className = `member-item ${!isMe ? "clickable" : ""} ${isActive ? "active" : ""}`;
        li.title = isMe ? "That's you!" : `Message ${u.username}`;
        li.innerHTML = `
            <span class="member-dot"></span>
            <span class="member-name">${escapeHtml(u.username)}${isMe ? " (you)" : ""}</span>
            ${hasUnread ? '<span class="unread-badge" title="New private message"></span>' : ""}
        `;

        if (!isMe) {
            li.addEventListener("click", () => openDirectMessage(u));
        }
        onlineUsersList.appendChild(li);
    });
    if (isDmView) {
        renderDmSidebar();
    }
}

function openDirectMessage(user) {
    activeDmUser = user;
    unreadDms.delete(user.id);
    setSidebarView(true);
    currentChannelNameEl.textContent = `@ ${user.username}`;
    currentChannelTopicEl.textContent = "Private direct message";
    messageInput.placeholder = `Message @${user.username}`;
    typingUsers.clear();
    updateTypingUI();
    renderOnlineUsers(onlineUsers);

    if (socket) {
        socket.emit("dm:history", { targetSocketId: user.id });
    }
}

function appendMessage(msg) {
    const item = document.createElement("div");
    item.className = "message-item";

    const authorName = msg.author?.username || "System";
    const isSystem = msg.author?.id === "system";
    const initial = authorName.charAt(0).toUpperCase();
    const time = msg.timestamp
        ? new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        : "";

    item.innerHTML = `
        <div class="message-avatar ${isSystem ? "system" : ""}">${escapeHtml(initial)}</div>
        <div class="message-body">
            <div class="message-meta">
                <span class="message-author">${escapeHtml(authorName)}</span>
                <span class="message-time">${time}</span>
            </div>
            <div class="message-content">${escapeHtml(msg.content)}</div>
        </div>
    `;
    messagesContainer.appendChild(item);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
}

function switchChannel(channelId) {
    activeDmUser = null;
    activeChannelId = channelId;
    setSidebarView(false);
    const ch = channels.find((c) => c.id === channelId);
    currentChannelNameEl.textContent = ch ? ch.name : channelId;
    currentChannelTopicEl.textContent = ch?.topic || "";
    messageInput.placeholder = `Message #${ch ? ch.name : channelId}`;
    typingUsers.clear();
    updateTypingUI();
    renderOnlineUsers(onlineUsers);

    if (socket) {
        socket.emit("channel:join", channelId);
    }
}

function updateTypingUI() {
    if (typingUsers.size === 0) {
        typingIndicator.textContent = "";
    } else if (typingUsers.size === 1) {
        const [name] = typingUsers;
        typingIndicator.textContent = `${name} is typing...`;
    } else {
        typingIndicator.textContent = `${Array.from(typingUsers).join(", ")} are typing...`;
    }
}

function connectSocket(displayName) {
    if (typeof io === "undefined") return;
    if (socket) socket.disconnect();

    socket = io();

    socket.on("connect", () => {
        socket.emit("user:join", { username: displayName });
    });

    socket.on("user:joined", (data) => {
        channels = data.channels || [];
        renderChannels();
        renderOnlineUsers(data.onlineUsers || []);
        switchChannel("general");
    });

    socket.on("channel:created", (newChannel) => {
        if (!channels.some((c) => c.id === newChannel.id)) {
            channels.push(newChannel);
            renderChannels();
        }
    });

    socket.on("channel:history", ({ channelId, messages }) => {
        if (activeDmUser || channelId !== activeChannelId) return;
        messagesContainer.innerHTML = "";
        (messages || []).forEach(appendMessage);
    });

    socket.on("message:new", (message) => {
        if (!activeDmUser && message.channelId === activeChannelId) {
            appendMessage(message);
        }
    });

    socket.on("dm:history", ({ targetSocketId, messages }) => {
        if (!activeDmUser || activeDmUser.id !== targetSocketId) return;
        messagesContainer.innerHTML = "";
        if (!messages || messages.length === 0) {
            const empty = document.createElement("div");
            empty.className = "dm-empty-state";
            empty.textContent = `This is the beginning of your direct message history with @${activeDmUser.username}.`;
            messagesContainer.appendChild(empty);
            return;
        }
        messages.forEach(appendMessage);
    });

    socket.on("dm:new", ({ message, peerId }) => {
        if (activeDmUser && activeDmUser.id === peerId) {
            const empty = messagesContainer.querySelector(".dm-empty-state");
            if (empty) empty.remove();
            appendMessage(message);
        } else {
            unreadDms.add(peerId);
            renderOnlineUsers(onlineUsers);
        }
    });

    socket.on("presence:update", (data) => {
        const users = data.onlineUsers || [];
        // If the person we're DMing went offline, return to #general
        if (activeDmUser && !users.some((u) => u.id === activeDmUser.id)) {
            switchChannel("general");
            return;
        }
        renderOnlineUsers(users);
    });

    socket.on("typing:update", ({ channelId, user, isTyping }) => {
        if (activeDmUser || channelId !== activeChannelId) return;
        if (isTyping) {
            typingUsers.add(user.username);
        } else {
            typingUsers.delete(user.username);
        }
        updateTypingUI();
    });
}

// Sending messages
messageForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const content = messageInput.value.trim();
    if (!content || !socket) return;

    if (activeDmUser) {
        socket.emit("dm:send", { targetSocketId: activeDmUser.id, content });
    } else {
        socket.emit("message:send", { channelId: activeChannelId, content });
        socket.emit("typing:stop", { channelId: activeChannelId });
    }
    messageInput.value = "";
});

// Typing indicator emitter
messageInput.addEventListener("input", () => {
    if (!socket || activeDmUser) return;
    socket.emit("typing:start", { channelId: activeChannelId });
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
        socket.emit("typing:stop", { channelId: activeChannelId });
    }, 1500);
});

// Server rail navigation
dmHomeBtn.addEventListener("click", () => {
    setSidebarView(true);
    const firstPeer = onlineUsers.find((u) => !socket || u.id !== socket.id);
    if (firstPeer && !activeDmUser) {
        openDirectMessage(firstPeer);
    }
});

serverHqBtn.addEventListener("click", () => {
    switchChannel(activeChannelId || "general");
});

// Create Channel UI handlers
addChannelBtn.addEventListener("click", () => {
    newChannelForm.classList.remove("hidden");
    newChannelInput.focus();
});

cancelChannelBtn.addEventListener("click", () => {
    newChannelForm.classList.add("hidden");
    newChannelInput.value = "";
});

newChannelForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = newChannelInput.value.trim();
    if (!name) return;

    try {
        const res = await fetch("/api/channels", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name })
        });
        if (res.ok) {
            const created = await res.json();
            newChannelForm.classList.add("hidden");
            newChannelInput.value = "";
            switchChannel(created.id);
        }
    } catch (err) {
        console.error("Failed to create channel:", err);
    }
});

// Listen for auth state changes
onAuthStateChanged(auth, (user) => {
    if (user) {
        const displayName = user.displayName || user.email?.split("@")[0] || "User";
        userName.textContent = displayName;
        userAvatar.textContent = displayName.charAt(0).toUpperCase();

        authWrapper.classList.add("hidden");
        chatApp.classList.remove("hidden");
        connectSocket(displayName);
    } else {
        if (socket) {
            socket.disconnect();
            socket = null;
        }
        chatApp.classList.add("hidden");
        authWrapper.classList.remove("hidden");
    }
});
