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
const userCard = document.getElementById("user-card");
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

// User Dashboard Elements
const userAvatar = document.getElementById("user-avatar");
const userName = document.getElementById("user-name");
const userEmail = document.getElementById("user-email");
const userUid = document.getElementById("user-uid");

let isSignupMode = false;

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
        await signOut(auth);
        authForm.reset();
        clearMessage();
    } catch (error) {
        showMessage("Failed to log out. Please try again.", "error");
    }
});

// Listen for auth state changes
onAuthStateChanged(auth, (user) => {
    if (user) {
        const displayName = user.displayName || user.email?.split("@")[0] || "User";
        userName.textContent = displayName;
        userEmail.textContent = user.email || "No email";
        userUid.textContent = user.uid;
        userAvatar.textContent = displayName.charAt(0).toUpperCase();

        authCard.classList.add("hidden");
        userCard.classList.remove("hidden");
    } else {
        authCard.classList.remove("hidden");
        userCard.classList.add("hidden");
    }
});