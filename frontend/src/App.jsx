import { useState, useEffect } from "react";

export default function App() {
  // Authentication & Loading States
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Login Form States
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  // Email Form States
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");

  // Submission & Feedback States
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [statusType, setStatusType] = useState(""); // "success", "error", or "info"

  // Helper to retrieve the backend URL (defensively trimming trailing slash)
  const getBackendUrl = () => {
    const url = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";
    return url.endsWith("/") ? url.slice(0, -1) : url;
  };

  // 1. Initial Authentication Check on Mount
  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch(`${getBackendUrl()}/auth/me`, {
          method: "GET",
          credentials: "include",
        });
        const data = await res.json();
        if (data.authenticated) {
          setIsAuthenticated(true);
        } else {
          setIsAuthenticated(false);
        }
      } catch (err) {
        console.error("Auth check failed:", err);
        setIsAuthenticated(false);
      } finally {
        setLoading(false);
      }
    }
    checkAuth();
  }, []);

  // 2. Handle Login Submission
  const handleLogin = async (e) => {
    e.preventDefault();
    setStatusMessage("");
    
    const trimmedUser = username.trim();
    const trimmedPass = password.trim();

    if (!trimmedUser || !trimmedPass) {
      setStatusMessage("Username and password are required.");
      setStatusType("error");
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch(`${getBackendUrl()}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username: trimmedUser, password: trimmedPass }),
        credentials: "include",
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setIsAuthenticated(true);
        setUsername("");
        setPassword("");
        setStatusMessage("");
      } else {
        setStatusMessage(data.message || "Invalid username or password.");
        setStatusType("error");
      }
    } catch (err) {
      console.error("Login request failed:", err);
      setStatusMessage("Invalid username or password.");
      setStatusType("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // 3. Handle Logout
  const handleLogout = async () => {
    try {
      await fetch(`${getBackendUrl()}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } catch (err) {
      console.error("Logout request failed:", err);
    } finally {
      setIsAuthenticated(false);
      setUsername("");
      setPassword("");
      setEmail("");
      setCompany("");
      setStatusMessage("");
      setStatusType("");
    }
  };

  // 4. Handle Email Outreach Send
  const handleSendEmail = async (e) => {
    e.preventDefault();
    setStatusMessage("");

    const trimmedEmail = email.trim();
    const trimmedCompany = company.trim();

    // Frontend validations
    if (!trimmedEmail) {
      setStatusMessage("Please enter a valid recruiter email.");
      setStatusType("error");
      return;
    }

    // Email format validation (basic pattern)
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setStatusMessage("Please enter a valid recruiter email.");
      setStatusType("error");
      return;
    }

    if (!trimmedCompany) {
      setStatusMessage("Please enter a company name.");
      setStatusType("error");
      return;
    }

    setIsSubmitting(true);
    setStatusMessage("Sending...");
    setStatusType("info");

    try {
      const res = await fetch(`${getBackendUrl()}/api/send`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: trimmedEmail, company: trimmedCompany }),
        credentials: "include",
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setStatusMessage("Email sent successfully.");
        setStatusType("success");
        // Reset inputs on success
        setEmail("");
        setCompany("");
      } else {
        setStatusMessage(data.message || "Failed to send email. Please try again.");
        setStatusType("error");
      }
    } catch (err) {
      console.error("Send email error:", err);
      setStatusMessage("Failed to send email. Please try again.");
      setStatusType("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Show a clean loading state on startup
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[200px]">
        <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
        <p className="mt-4 text-sm text-gray-500 font-medium">Checking session...</p>
      </div>
    );
  }

  // --- LOGIN INTERFACE ---
  if (!isAuthenticated) {
    return (
      <div className="w-full max-w-md bg-white rounded-xl shadow-lg border border-gray-100 p-8">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Cold Email Sender</h1>
          <p className="text-sm text-gray-400 mt-1">Enter your private credentials</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Username
            </label>
            <input
              type="text"
              required
              disabled={isSubmitting}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-gray-50 disabled:text-gray-400 transition"
              placeholder="Username"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Password
            </label>
            <input
              type="password"
              required
              disabled={isSubmitting}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-gray-50 disabled:text-gray-400 transition"
              placeholder="••••••••"
            />
          </div>

          {statusMessage && (
            <div className="p-3.5 bg-red-50 text-red-700 text-xs font-medium rounded-lg border border-red-100">
              {statusMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-medium py-2.5 px-4 rounded-lg text-sm shadow-sm transition disabled:opacity-50"
          >
            {isSubmitting ? "Logging in..." : "Login"}
          </button>
        </form>
      </div>
    );
  }

  // --- SENDER INTERFACE ---
  return (
    <div className="w-full max-w-md bg-white rounded-xl shadow-lg border border-gray-100 p-8">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Cold Email Sender</h1>
        <p className="text-sm text-gray-400 mt-1">Configure outreach details</p>
      </div>

      <form onSubmit={handleSendEmail} className="space-y-5">
        <div>
          <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
            Recruiter Email
          </label>
          <input
            type="text"
            disabled={isSubmitting}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-gray-50 disabled:text-gray-400 transition"
            placeholder="recruiter@company.com"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
            Company Name
          </label>
          <input
            type="text"
            disabled={isSubmitting}
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:bg-gray-50 disabled:text-gray-400 transition"
            placeholder="Example Company"
          />
        </div>

        {statusMessage && (
          <div
            className={`p-3.5 text-xs font-medium rounded-lg border transition ${
              statusType === "success"
                ? "bg-green-50 text-green-700 border-green-100"
                : statusType === "error"
                ? "bg-red-50 text-red-700 border-red-100"
                : "bg-blue-50 text-blue-700 border-blue-100"
            }`}
          >
            {statusMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-medium py-2.5 px-4 rounded-lg text-sm shadow-sm transition disabled:opacity-50"
        >
          {isSubmitting ? "Sending..." : "Send Email"}
        </button>
      </form>

      <div className="mt-8 pt-6 border-t border-gray-100 flex justify-center">
        <button
          onClick={handleLogout}
          className="text-xs text-gray-400 hover:text-gray-600 font-medium transition cursor-pointer"
        >
          Logout
        </button>
      </div>
    </div>
  );
}
