
import { useEffect, useState } from "react";
import "./App.css";
import {
  Brain, Sparkles, ChevronRight, GraduationCap, Trophy,
  ShieldCheck, Zap, BookOpen, Home, BarChart3, Award,
  Clock3, Activity, LogOut, Settings, Menu, X, Plus,
  CircleHelp, RefreshCw
} from "lucide-react";

import { supabase, isSupabaseConfigured } from "./lib/supabase";

export default function App() {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState("student");
  const [page, setPage] = useState("Overview");
  const [authMode, setAuthMode] = useState("login");
  const [showAuth, setShowAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [quizzes, setQuizzes] = useState([]);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: ""
  });

  // LOAD AND VERIFY USER PROFILE
  async function loadProfile(authUser) {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", authUser.id)
      .single();

    if (error || !data) {
      await supabase.auth.signOut();
      setUser(null);
      setError("Your profile could not be verified. Please contact support.");
      return;
    }

    setUser({
      id: data.id,
      name: data.full_name,
      email: authUser.email
    });

    setRole(data.role);
  }

  // CHECK EXISTING SESSION
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;

    async function initialize() {
      const { data } = await supabase.auth.getSession();

      if (!mounted) return;

      if (data.session?.user) {
        await loadProfile(data.session.user);
      }

      if (mounted) setLoading(false);
    }

    initialize();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!mounted) return;

        if (session?.user) {
          Promise.resolve().then(() => {
            if (mounted) loadProfile(session.user);
          });
        } else {
          setUser(null);
        }
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // LOAD QUIZZES FROM SUPABASE
  useEffect(() => {
    if (!user) return;

    async function fetchQuizzes() {
      const query = supabase
        .from("quizzes")
        .select("id, title, subject, description, duration_minutes, status")
        .order("created_at", { ascending: false });

      if (role === "student") {
        query.eq("status", "published");
      } else {
        query.eq("teacher_id", user.id);
      }

      const { data, error } = await query;

      if (!error) setQuizzes(data || []);
    }

    fetchQuizzes();
  }, [user, role]);

  // AUTHENTICATION
  async function authenticate(event) {
    event.preventDefault();

    setError("");
    setMessage("");
    setAuthLoading(true);

    if (!isSupabaseConfigured) {
      setError("Supabase is not configured. Check your .env file.");
      setAuthLoading(false);
      return;
    }

    try {
      if (authMode === "signup") {
        if (role !== "student") {
          throw new Error("Teacher accounts must be approved by an administrator.");
        }

        const { data, error } = await supabase.auth.signUp({
          email: form.email.trim(),
          password: form.password,
          options: {
            data: {
              name: form.name.trim()
            },
            emailRedirectTo: window.location.origin
          }
        });

        if (error) throw error;

        if (data.session) {
          await loadProfile(data.user);
          setShowAuth(false);
        } else {
          setMessage(
            "Registration successful! Please verify your email before logging in."
          );
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: form.email.trim(),
          password: form.password
        });

        if (error) throw error;

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("id, full_name, role")
          .eq("id", data.user.id)
          .single();

        if (profileError || !profile) {
          await supabase.auth.signOut();
          throw new Error("Your account profile could not be verified.");
        }

        if (profile.role !== role) {
          await supabase.auth.signOut();
          throw new Error(
            `This account is registered as a ${profile.role}. Please select the correct portal.`
          );
        }

        setUser({
          id: profile.id,
          name: profile.full_name,
          email: data.user.email
        });

        setRole(profile.role);
        setShowAuth(false);
        setPage("Overview");
      }
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setAuthLoading(false);
    }
  }

  // LOGOUT
  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setError(error.message);
      return;
    }

    setUser(null);
    setQuizzes([]);
    setPage("Overview");
    setShowAuth(false);
  }

  function openAuth(mode, selectedRole) {
    setAuthMode(mode);
    setRole(selectedRole);
    setShowAuth(true);
    setError("");
    setMessage("");
  }

  const navigation = [
    { name: "Overview", icon: Home },
    { name: "My Quizzes", icon: BookOpen },
    { name: "Leaderboard", icon: Trophy },
    { name: "Analytics", icon: BarChart3 },
    { name: "Achievements", icon: Award }
  ];

  // INITIAL LOADING
  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-logo"><Brain size={40} /></div>
        <h2>Entering QuizVerse...</h2>
        <p>Byte is preparing your workspace 🤖</p>
      </div>
    );
  }

  // CONFIGURATION WARNING
  if (!isSupabaseConfigured) {
    return (
      <div className="loading-screen">
        <Brain size={45} color="#a78bfa" />
        <h2>Supabase connection missing</h2>
        <p>Check your root .env file and restart your Vite server.</p>
      </div>
    );
  }

  // PUBLIC LANDING PAGE
  if (!user) {
    return (
      <div className="landing">
        <nav className="top-nav">
          <a href="#" className="brand">
            <span className="brand-icon"><Brain /></span>
            Quiz<span>Verse</span>
          </a>

          <div className="nav-links">
            <a href="#features">Features</a>
            <a href="#experience">Experience</a>
            <button
              className="btn-outline"
              onClick={() => openAuth("login", "student")}
            >
              Log in
            </button>
          </div>
        </nav>

        <main className="hero">
          <div className="hero-content">
            <div className="announcement">
              <Sparkles size={14} /> THE FUTURE OF QUIZZING
            </div>

            <h1>
              Learn. Play.<br />
              <span>Level Up.</span>
            </h1>

            <p>
              Turn ordinary examinations into extraordinary experiences.
              Challenge yourself, compete with friends and discover your potential.
            </p>

            <div className="hero-actions">
              <button
                className="btn-primary"
                onClick={() => openAuth("signup", "student")}
              >
                Start your journey <ChevronRight size={18} />
              </button>

              <a className="learn-link" href="#features">
                Explore QuizVerse ↗
              </a>
            </div>

            <div className="hero-stats">
              <div><strong>02</strong><span>Unique portals</span></div>
              <div><strong>∞</strong><span>Learning possibilities</span></div>
              <div><strong>24/7</strong><span>Learning access</span></div>
            </div>
          </div>

          <div className="hero-visual">
            <div className="glow-orb" />
            <div className="mascot">
              <div className="mascot-face">🤖</div>
              <div className="mascot-name">BYTE</div>
              <p>Your learning companion</p>
            </div>

            <div className="floating-card card-top">
              <span>⚡</span>
              <div><strong>Instant results</strong><small>Every challenge counts!</small></div>
            </div>

            <div className="floating-card card-bottom">
              <span>🏆</span>
              <div><strong>Level up!</strong><small>Your journey starts here.</small></div>
            </div>
          </div>
        </main>

        <section className="features" id="features">
          <div className="section-heading">
            <span>THE QUIZVERSE EXPERIENCE</span>
            <h2>More than just a quiz.</h2>
            <p>Everything you need to teach, learn and compete.</p>
          </div>

          <div className="feature-grid">
            <Feature icon={<GraduationCap />} title="Teacher Portal" text="Create quizzes, manage students and monitor performance." />
            <Feature icon={<Zap />} title="Instant Results" text="Get scores and performance insights immediately." />
            <Feature icon={<ShieldCheck />} title="Smart Proctoring" text="Browser-based examination monitoring." />
            <Feature icon={<Trophy />} title="Leaderboard" text="Earn XP, unlock achievements and compete." />
          </div>
        </section>

        <section className="experience" id="experience">
          <div className="section-heading">
            <span>MADE FOR EVERY LEARNER</span>
            <h2>Choose your adventure.</h2>
          </div>

          <div className="portal-grid">
            <div className="portal-card">
              <span>🧑‍🏫</span>
              <h3>Teacher portal</h3>
              <p>Create examinations, manage questions and view student results.</p>
              <button
                className="btn-outline"
                onClick={() => openAuth("login", "teacher")}
              >
                Teacher login <ChevronRight size={16} />
              </button>
              <small>Teacher accounts require administrator approval.</small>
            </div>

            <div className="portal-card">
              <span>🧑‍🚀</span>
              <h3>Student portal</h3>
              <p>Join quizzes, earn rewards and climb the leaderboard.</p>
              <button
                className="btn-primary"
                onClick={() => openAuth("signup", "student")}
              >
                Join as student <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </section>

        {showAuth && (
          <div className="modal-overlay" onClick={() => setShowAuth(false)}>
            <div className="auth-modal" onClick={e => e.stopPropagation()}>
              <button className="modal-close" onClick={() => setShowAuth(false)}>
                <X />
              </button>

              <div className="auth-mascot">🤖</div>
              <span className="welcome-tag">
                <Sparkles size={13} /> WELCOME TO QUIZVERSE
              </span>

              <h2>
                {authMode === "login" ? "Welcome back!" : "Join the adventure."}
              </h2>

              <p>Sign in and get ready to level up.</p>

              <div className="auth-tabs">
                <button
                  className={role === "student" ? "active" : ""}
                  onClick={() => {
                    setRole("student");
                    setError("");
                    if (authMode === "signup") setAuthMode("signup");
                  }}
                >
                  Student
                </button>

                <button
                  className={role === "teacher" ? "active" : ""}
                  onClick={() => {
                    setRole("teacher");
                    setAuthMode("login");
                    setError("");
                  }}
                >
                  Teacher
                </button>
              </div>

              <form onSubmit={authenticate}>
                {authMode === "signup" && (
                  <label>
                    Full name
                    <input
                      required
                      value={form.name}
                      onChange={e => setForm({ ...form, name: e.target.value })}
                      placeholder="Your name"
                    />
                  </label>
                )}

                <label>
                  Email address
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={e => setForm({ ...form, email: e.target.value })}
                    placeholder="you@example.com"
                  />
                </label>

                <label>
                  Password
                  <input
                    required
                    minLength={6}
                    type="password"
                    value={form.password}
                    onChange={e => setForm({ ...form, password: e.target.value })}
                    placeholder="At least 6 characters"
                  />
                </label>

                {error && <p className="auth-error">{error}</p>}
                {message && <p className="auth-success">{message}</p>}

                <button className="btn-primary auth-submit" disabled={authLoading}>
                  {authLoading
                    ? "Please wait..."
                    : authMode === "login"
                      ? "Let's go!"
                      : "Create student account"}
                  <ChevronRight size={17} />
                </button>
              </form>

              {role === "student" && (
                <div className="auth-switch">
                  {authMode === "login"
                    ? "New to QuizVerse?"
                    : "Already have an account?"}
                  <button
                    onClick={() => {
                      setAuthMode(authMode === "login" ? "signup" : "login");
                      setError("");
                      setMessage("");
                    }}
                  >
                    {authMode === "login" ? "Sign up" : "Log in"}
                  </button>
                </div>
              )}

              {role === "teacher" && (
                <p className="demo-note">
                  Teacher accounts are created or approved by the administrator.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // AUTHENTICATED DASHBOARD
  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand side-brand">
          <span className="brand-icon"><Brain /></span>
          Quiz<span>Verse</span>
          <button className="mobile-close" onClick={() => setMenuOpen(false)}>
            <X />
          </button>
        </div>

        <div className="profile-card">
          <div className="profile-avatar">
            {role === "teacher" ? "🧑‍🏫" : "🧑‍🚀"}
          </div>
          <div>
            <strong>{user.name}</strong>
            <small>{role} account</small>
          </div>
        </div>

        <small className="nav-label">WORKSPACE</small>

        {navigation.map(item => (
          <button
            key={item.name}
            className={`side-link ${page === item.name ? "selected" : ""}`}
            onClick={() => {
              setPage(item.name);
              setMenuOpen(false);
            }}
          >
            <item.icon size={19} />
            {item.name}
          </button>
        ))}

        <div className="sidebar-bottom">
          <button className="side-link">
            <Settings size={19} /> Settings
          </button>

          <button className="side-link logout" onClick={logout}>
            <LogOut size={19} /> Log out
          </button>

          <div className="byte-tip">
            <div>🤖</div>
            <strong>Byte says...</strong>
            <p>
              {role === "teacher"
                ? "Ready to create an awesome quiz?"
                : "Every question is a chance to level up!"}
            </p>
          </div>

          <small className="version">QUIZVERSE V1.0</small>
        </div>
      </aside>

      {menuOpen && (
        <div className="mobile-overlay" onClick={() => setMenuOpen(false)} />
      )}

      <main className="dashboard">
        <header className="dashboard-header">
          <button className="mobile-menu" onClick={() => setMenuOpen(true)}>
            <Menu />
          </button>

          <div>
            <small>WORKSPACE / {role.toUpperCase()}</small>
            <h2>{page}</h2>
          </div>

          <div className="header-right">
            <div className="online-status"><span /> System online</div>
            <button className="icon-button"><CircleHelp /></button>
            <div className="header-avatar">
              {role === "teacher" ? "🧑‍🏫" : "🧑‍🚀"}
            </div>
          </div>
        </header>

        <div className="dashboard-content">
          <div className="welcome-banner">
            <div>
              <span className="welcome-tag">
                <Sparkles size={13} /> YOUR SPACE, YOUR PACE
              </span>
              <h1>
                {role === "teacher"
                  ? "Let's make learning happen!"
                  : "Ready to level up?"}
              </h1>
              <p>
                {role === "teacher"
                  ? "Your classroom is waiting. Create something amazing."
                  : "Your next challenge is just around the corner."}
              </p>
            </div>
            <div className="banner-mascot">
              {role === "teacher" ? "🦉" : "🤖"}
            </div>
          </div>

          <div className="stats-grid">
            <Stat icon={<BookOpen />} label="Available quizzes" value={quizzes.length} />
            <Stat icon={<Trophy />} label="XP earned" value="0" />
            <Stat icon={<Activity />} label="Average score" value="--" />
            <Stat icon={<Clock3 />} label="Time invested" value="0h" />
          </div>

          <div className="content-grid">
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h3>{role === "teacher" ? "Manage your quizzes" : "Explore quizzes"}</h3>
                  <p>Live data from your QuizVerse database</p>
                </div>

                {role === "teacher" && (
                  <button
                    className="btn-primary small"
                    onClick={() => setPage("Create Quiz")}
                  >
                    <Plus size={16} /> Create quiz
                  </button>
                )}
              </div>

              {page === "Leaderboard" ? (
                <div className="empty-state">
                  <Trophy size={32} />
                  <h3>Leaderboard coming soon!</h3>
                  <p>Student rankings will appear here once quiz results are available.</p>
                </div>
              ) : page === "Create Quiz" ? (
                <div className="empty-state">
                  <Sparkles size={32} />
                  <h3>Quiz builder coming next!</h3>
                  <p>We'll build the complete teacher quiz creation system next.</p>
                </div>
              ) : page === "Analytics" || page === "Achievements" ? (
                <div className="empty-state">
                  <BarChart3 size={32} />
                  <h3>{page} coming soon!</h3>
                  <p>Your performance data will appear here.</p>
                </div>
              ) : quizzes.length === 0 ? (
                <div className="empty-state">
                  <BookOpen size={32} />
                  <h3>No quizzes yet</h3>
                  <p>
                    {role === "teacher"
                      ? "Create your first quiz to get started."
                      : "Your teacher hasn't published any quizzes yet."}
                  </p>
                </div>
              ) : (
                quizzes.map(quiz => (
                  <div className="quiz-row" key={quiz.id}>
                    <div className="quiz-icon">📝</div>
                    <div className="quiz-info">
                      <strong>{quiz.title}</strong>
                      <small>
                        {quiz.subject || "General"} · {quiz.duration_minutes} minutes
                      </small>
                    </div>
                    <span className={`status ${quiz.status}`}>
                      {quiz.status}
                    </span>
                    <ChevronRight size={17} />
                  </div>
                ))
              )}

              <button
                className="btn-outline"
                style={{ marginTop: 15 }}
                onClick={() => {
                  setQuizzes([]);
                  setPage("Overview");
                  window.location.reload();
                }}
              >
                <RefreshCw size={14} /> Refresh dashboard
              </button>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h3>Meet Byte</h3>
                  <p>Your QuizVerse companion</p>
                </div>
                <Sparkles color="#FBBF24" />
              </div>

              <div className="empty-state">
                <div style={{ fontSize: 65 }}>🤖</div>
                <h3>Hey, {user.name.split(" ")[0]}!</h3>
                <p>
                  {role === "teacher"
                    ? "Let's build something brilliant for your students."
                    : "Ready for your next learning adventure?"}
                </p>
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

function Feature({ icon, title, text }) {
  return (
    <div className="feature-card">
      <div className="feature-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

function Stat({ icon, label, value }) {
  return (
    <div className="stat-card">
      <div className="stat-icon">{icon}</div>
      <small>{label}</small>
      <h2>{value}</h2>
      <span>Your learning snapshot</span>
    </div>
  );
}
