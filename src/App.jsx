
import { useEffect, useState } from "react";
import "./App.css";
import {
  Brain, Sparkles, ChevronRight, GraduationCap, Trophy,
  ShieldCheck, Zap, BookOpen, Home, BarChart3, Award,
  Clock3, Activity, LogOut, Settings, Menu, X, Plus,
  CircleHelp, RefreshCw, Trash2, Save, Send, ArrowLeft
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "./lib/supabase";

const builderInput = {
  width: "100%",
  boxSizing: "border-box",
  padding: "12px 14px",
  borderRadius: 10,
  border: "1px solid rgba(167,139,250,.25)",
  background: "#11101e",
  color: "#f8fafc",
  font: "inherit"
};

const builderLabel = {
  display: "grid",
  gap: 8,
  color: "#c4b5fd",
  fontSize: 13,
  fontWeight: 600
};

const builderCard = {
  background: "#171525",
  border: "1px solid rgba(167,139,250,.18)",
  borderRadius: 16,
  padding: 22
};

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
  const [selectedQuiz, setSelectedQuiz] = useState(null);
  const [activeAttempt, setActiveAttempt] = useState(null);
  const [attemptQuestions, setAttemptQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [attemptBusy, setAttemptBusy] = useState(false);
  const [attemptError, setAttemptError] = useState("");
  const [attemptResult, setAttemptResult] = useState(null);
  const [violationCount, setViolationCount] = useState(0);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: ""
  });

  // TEACHER QUIZ BUILDER
  const blankQuestion = () => ({
    id: crypto.randomUUID(),
    prompt: "",
    options: ["", "", "", ""],
    correctIndex: 0,
    points: 1,
    explanation: ""
  });

  const [quizForm, setQuizForm] = useState({
    title: "",
    subject: "",
    description: "",
    duration_minutes: 30,
    starts_at: "",
    ends_at: "",
    max_attempts: 1,
    shuffle_questions: false
  });

  const [questions, setQuestions] = useState([blankQuestion()]);
  const [builderBusy, setBuilderBusy] = useState(false);
  const [builderError, setBuilderError] = useState("");
  const [builderMessage, setBuilderMessage] = useState("");
  const [editingQuizId, setEditingQuizId] = useState(null);
  const [teacherQuestions, setTeacherQuestions] = useState([]);
  const [teacherQuestionsLoading, setTeacherQuestionsLoading] = useState(false);
  const [teacherQuestionsError, setTeacherQuestionsError] = useState("");
  const [performanceRows, setPerformanceRows] = useState([]);
  const [leaderboardRows, setLeaderboardRows] = useState([]);
  const [performanceLoading, setPerformanceLoading] = useState(false);
  const [performanceError, setPerformanceError] = useState("");

  const totalPoints = questions.reduce(
    (sum, question) => sum + (Number(question.points) || 0),
    0
  );

  function resetBuilder() {
    setEditingQuizId(null);
    setQuizForm({
      title: "",
      subject: "",
      description: "",
      duration_minutes: 30,
      starts_at: "",
      ends_at: "",
      max_attempts: 1,
      shuffle_questions: false
    });

    setQuestions([blankQuestion()]);
    setBuilderError("");
    setBuilderMessage("");
  }

  function updateQuestion(id, field, value) {
    setQuestions(current =>
      current.map(question =>
        question.id === id
          ? { ...question, [field]: value }
          : question
      )
    );
  }

  function updateOption(id, index, value) {
    setQuestions(current =>
      current.map(question => {
        if (question.id !== id) return question;

        const options = [...question.options];
        options[index] = value;

        return { ...question, options };
      })
    );
  }

  function validateBuilder() {
    if (!quizForm.title.trim()) return "Enter a quiz title.";
    if (!quizForm.subject.trim()) return "Enter a subject.";

    if (Number(quizForm.duration_minutes) < 1) {
      return "Duration must be at least 1 minute.";
    }

    if (Number(quizForm.max_attempts) < 1) {
      return "Maximum attempts must be at least 1.";
    }

    for (let i = 0; i < questions.length; i++) {
      const question = questions[i];

      if (!question.prompt.trim()) {
        return `Enter the text for Question ${i + 1}.`;
      }

      if (question.options.some(option => !option.trim())) {
        return `Fill all four options for Question ${i + 1}.`;
      }

      if (
        new Set(question.options.map(option => option.trim())).size !== 4
      ) {
        return `Question ${i + 1} needs four different options.`;
      }

      if (Number(question.points) < 1) {
        return `Question ${i + 1} must have at least 1 mark.`;
      }
    }

    if (
      quizForm.starts_at &&
      quizForm.ends_at &&
      new Date(quizForm.ends_at) <= new Date(quizForm.starts_at)
    ) {
      return "The end date must be later than the start date.";
    }

    return "";
  }

  async function fetchQuizzes() {
    if (!user || !supabase) return;

    let query = supabase
      .from("quizzes")
      .select(`
        id,
        title,
        subject,
        description,
        duration_minutes,
        total_points,
        status,
        starts_at,
        ends_at,
        max_attempts,
        shuffle_questions,
        created_at
      `)
      .order("created_at", { ascending: false });

    if (role === "student") {
      query = query.eq("status", "published");
    } else {
      query = query.eq("teacher_id", user.id);
    }

    const { data, error } = await query;

    if (error) {
      console.error("Could not load quizzes:", error.message);
      return;
    }

    setQuizzes(data || []);
  }

  async function loadTeacherQuestions(quiz) {
    if (role !== "teacher" || !quiz?.id) return;
    setTeacherQuestionsLoading(true);
    setTeacherQuestionsError("");
    setSelectedQuiz(quiz);
    try {
      const { data: questionRows, error: questionError } = await supabase
        .from("questions")
        .select("id, prompt, options, points, position")
        .eq("quiz_id", quiz.id)
        .order("position", { ascending: true });
      if (questionError) throw questionError;

      const ids = (questionRows || []).map(question => question.id);
      let keyRows = [];
      if (ids.length) {
        const { data, error } = await supabase
          .from("quiz_answer_keys")
          .select("question_id, correct_option, explanation")
          .in("question_id", ids);
        if (error) throw error;
        keyRows = data || [];
      }
      const keysById = Object.fromEntries(
        keyRows.map(item => [item.question_id, item])
      );
      setTeacherQuestions((questionRows || []).map(question => ({
        ...question,
        answerKey: keysById[question.id] || null
      })));
      setPage("Quiz Questions");
    } catch (err) {
      setTeacherQuestionsError(err.message || "Could not load quiz questions.");
    } finally {
      setTeacherQuestionsLoading(false);
    }
  }

  async function loadQuizForEditing(quiz) {
    if (role !== "teacher" || !quiz?.id) return;
    setBuilderError("");
    setBuilderMessage("");
    setBuilderBusy(true);
    try {
      const { data: questionRows, error: questionError } = await supabase
        .from("questions")
        .select("id, prompt, options, points, position")
        .eq("quiz_id", quiz.id)
        .order("position", { ascending: true });
      if (questionError) throw questionError;

      const ids = (questionRows || []).map(question => question.id);
      let keyRows = [];
      if (ids.length) {
        const { data, error } = await supabase
          .from("quiz_answer_keys")
          .select("question_id, correct_option, explanation")
          .in("question_id", ids);
        if (error) throw error;
        keyRows = data || [];
      }
      const keyById = Object.fromEntries(
        keyRows.map(item => [item.question_id, item])
      );

      setQuizForm({
        title: quiz.title || "",
        subject: quiz.subject || "",
        description: quiz.description || "",
        duration_minutes: quiz.duration_minutes || 30,
        starts_at: quiz.starts_at ? new Date(quiz.starts_at).toISOString().slice(0, 16) : "",
        ends_at: quiz.ends_at ? new Date(quiz.ends_at).toISOString().slice(0, 16) : "",
        max_attempts: quiz.max_attempts || 1,
        shuffle_questions: Boolean(quiz.shuffle_questions)
      });
      setQuestions((questionRows || []).map(question => {
        const options = Array.isArray(question.options) ? question.options : ["", "", "", ""];
        const key = keyById[question.id];
        return {
          id: crypto.randomUUID(),
          dbId: question.id,
          prompt: question.prompt || "",
          options: [...options],
          correctIndex: Math.max(0, options.indexOf(key?.correct_option)),
          points: question.points || 1,
          explanation: key?.explanation || ""
        };
      }));
      if (!questionRows?.length) setQuestions([blankQuestion()]);
      setEditingQuizId(quiz.id);
      setBuilderError("");
      setBuilderMessage("");
      setPage("Create Quiz");
    } catch (err) {
      setBuilderError(err.message || "Could not load this quiz for editing.");
      setPage("Create Quiz");
    } finally {
      setBuilderBusy(false);
    }
  }

  async function deleteTeacherQuestion(questionId) {
    if (!window.confirm("Delete this question? This cannot be undone.")) return;
    try {
      const { error } = await supabase
        .from("questions")
        .delete()
        .eq("id", questionId);
      if (error) throw error;
      setTeacherQuestions(current => current.filter(question => question.id !== questionId));
    } catch (err) {
      setTeacherQuestionsError(err.message || "Could not delete the question.");
    }
  }

  async function deleteTeacherQuiz(quiz) {
    if (!window.confirm(`Delete "${quiz.title}" and all its questions? This cannot be undone.`)) return;
    try {
      const { error } = await supabase.from("quizzes").delete().eq("id", quiz.id);
      if (error) throw error;
      setSelectedQuiz(null);
      await fetchQuizzes();
      setPage("My Quizzes");
    } catch (err) {
      setAttemptError(err.message || "Could not delete this quiz.");
    }
  }

  async function saveQuiz(status) {
    setBuilderError("");
    setBuilderMessage("");

    const validation = validateBuilder();

    if (validation) {
      setBuilderError(validation);
      return;
    }

    if (role !== "teacher") {
      setBuilderError("Only teachers can create quizzes.");
      return;
    }

    setBuilderBusy(true);

    let createdQuizId = null;

    try {
      if (editingQuizId) {
        const { error: updateQuizError } = await supabase
          .from("quizzes")
          .update({
            title: quizForm.title.trim(),
            subject: quizForm.subject.trim(),
            description: quizForm.description.trim() || null,
            duration_minutes: Number(quizForm.duration_minutes),
            total_points: totalPoints,
            status,
            starts_at: quizForm.starts_at ? new Date(quizForm.starts_at).toISOString() : null,
            ends_at: quizForm.ends_at ? new Date(quizForm.ends_at).toISOString() : null,
            max_attempts: Number(quizForm.max_attempts),
            shuffle_questions: quizForm.shuffle_questions
          })
          .eq("id", editingQuizId);
        if (updateQuizError) throw updateQuizError;

        const { data: existingRows, error: existingError } = await supabase
          .from("questions")
          .select("id")
          .eq("quiz_id", editingQuizId);
        if (existingError) throw existingError;

        const retainedIds = [];
        for (let index = 0; index < questions.length; index++) {
          const question = questions[index];
          const row = {
            quiz_id: editingQuizId,
            prompt: question.prompt.trim(),
            question_type: "mcq",
            options: question.options.map(option => option.trim()),
            points: Number(question.points),
            position: index + 1
          };
          let questionId = question.dbId;
          if (questionId) {
            const { error } = await supabase.from("questions").update(row).eq("id", questionId);
            if (error) throw error;
          } else {
            const { data, error } = await supabase.from("questions").insert(row).select("id").single();
            if (error) throw error;
            questionId = data.id;
          }
          retainedIds.push(questionId);
          const answerKey = {
            question_id: questionId,
            correct_option: question.options[question.correctIndex].trim(),
            explanation: question.explanation.trim() || null
          };
          const { error: keyError } = await supabase
            .from("quiz_answer_keys")
            .upsert(answerKey, { onConflict: "question_id" });
          if (keyError) throw keyError;
        }

        const removedIds = (existingRows || [])
          .map(row => row.id)
          .filter(id => !retainedIds.includes(id));
        if (removedIds.length) {
          const { error } = await supabase.from("questions").delete().in("id", removedIds);
          if (error) throw error;
        }

        setBuilderMessage("Quiz updated successfully.");
        setEditingQuizId(null);
        await fetchQuizzes();
        setPage("My Quizzes");
        return;
      }

      const { data: quiz, error: quizError } = await supabase
        .from("quizzes")
        .insert({
          teacher_id: user.id,
          title: quizForm.title.trim(),
          subject: quizForm.subject.trim(),
          description: quizForm.description.trim() || null,
          duration_minutes: Number(quizForm.duration_minutes),
          total_points: totalPoints,
          status,
          starts_at: quizForm.starts_at
            ? new Date(quizForm.starts_at).toISOString()
            : null,
          ends_at: quizForm.ends_at
            ? new Date(quizForm.ends_at).toISOString()
            : null,
          max_attempts: Number(quizForm.max_attempts),
          shuffle_questions: quizForm.shuffle_questions
        })
        .select("id")
        .single();

      if (quizError) throw quizError;

      createdQuizId = quiz.id;

      const questionRows = questions.map((question, index) => ({
        quiz_id: quiz.id,
        prompt: question.prompt.trim(),
        question_type: "mcq",
        options: question.options.map(option => option.trim()),
        points: Number(question.points),
        position: index + 1
      }));

      const { data: savedQuestions, error: questionError } =
        await supabase
          .from("questions")
          .insert(questionRows)
          .select("id, position");

      if (questionError) throw questionError;

      const answerRows = savedQuestions.map(saved => {
        const source = questions[saved.position - 1];

        return {
          question_id: saved.id,
          correct_option: source.options[source.correctIndex].trim(),
          explanation: source.explanation.trim() || null
        };
      });

      const { error: answerError } = await supabase
        .from("quiz_answer_keys")
        .insert(answerRows);

      if (answerError) throw answerError;

      setBuilderMessage(
        status === "published"
          ? "Quiz published successfully."
          : "Quiz saved as draft."
      );

      await fetchQuizzes();
      resetBuilder();
      setPage("My Quizzes");
    } catch (err) {
      console.error(err);

      setBuilderError(
        createdQuizId
          ? `Quiz was created but a later save step failed: ${err.message}. Check My Quizzes before retrying.`
          : err.message || "Could not save the quiz."
      );
    } finally {
      setBuilderBusy(false);
    }
  }

  // USER PROFILE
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

  // SESSION PERSISTENCE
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

  // LOAD QUIZZES WHEN USER OR ROLE CHANGES
  useEffect(() => {
    fetchQuizzes();
  }, [user, role]);

  // AUTHENTICATION
  async function authenticate(event) {
    event.preventDefault();

    setError("");
    setMessage("");
    setAuthLoading(true);

    try {
      if (authMode === "signup") {
        if (role !== "student") {
          throw new Error(
            "Teacher accounts must be approved by an administrator."
          );
        }

        const { data, error } = await supabase.auth.signUp({
          email: form.email.trim(),
          password: form.password,
          options: {
            data: { name: form.name.trim() },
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
    setSelectedQuiz(null);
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

  // EXAMINATION SYSTEM
  async function logProctorEvent(eventType, details = {}, attemptId = activeAttempt?.attempt_id) {
    if (!attemptId || !supabase) return;
    const { error } = await supabase.from("proctoring_logs").insert({
      attempt_id: attemptId,
      event_type: eventType,
      details
    });
    if (error) console.warn("Proctoring event could not be saved:", error.message);
  }

  async function startQuizAttempt() {
    if (!selectedQuiz || role !== "student" || attemptBusy) return;
    setAttemptBusy(true);
    setAttemptError("");
    setMessage("");
    setAnswers({});
    setAttemptResult(null);
    try {
      const { data, error } = await supabase.rpc("start_quiz_attempt", {
        p_quiz_id: selectedQuiz.id
      });
      if (error) throw error;
      const payload = Array.isArray(data) ? data[0] : data;
      if (!payload?.attempt_id) {
        throw new Error("The server did not return an attempt ID. Check the start_quiz_attempt function.");
      }
      const qs = Array.isArray(payload.questions) ? payload.questions : [];
      if (!qs.length) throw new Error("This quiz has no available questions yet.");
      setActiveAttempt(payload);
      setAttemptQuestions(qs);
      const startedAt = payload.started_at ? new Date(payload.started_at).getTime() : Date.now();
      const duration = Number(payload.duration_minutes || selectedQuiz.duration_minutes || 1) * 60;
      setRemainingSeconds(Math.max(0, Math.ceil((startedAt + duration * 1000 - Date.now()) / 1000)));
      setViolationCount(0);
      setPage("Quiz Attempt");
      await logProctorEvent("attempt_started", { quiz_id: selectedQuiz.id }, payload.attempt_id);
    } catch (err) {
      setAttemptError(err.message || "Could not start this quiz.");
    } finally {
      setAttemptBusy(false);
    }
  }

  async function submitQuizAttempt(autoSubmitted = false) {
    if (!activeAttempt?.attempt_id || attemptBusy || attemptResult) return;
    setAttemptBusy(true);
    setAttemptError("");
    try {
      const answerRows = attemptQuestions.map(question => ({
        question_id: question.id || question.question_id,
        selected_option: answers[question.id || question.question_id] || ""
      }));
      const { data, error } = await supabase.rpc("submit_quiz_attempt", {
        p_attempt_id: activeAttempt.attempt_id,
        p_answers: answerRows
      });
      if (error) throw error;
      const result = Array.isArray(data) ? data[0] : data;
      setAttemptResult(result);
      setPage("Quiz Result");
      if (autoSubmitted) setMessage("Time is up. Your quiz was submitted automatically.");
      else setMessage("Your quiz has been submitted successfully.");
    } catch (err) {
      setAttemptError(err.message || "Could not submit your quiz. Please try again.");
    } finally {
      setAttemptBusy(false);
    }
  }

  useEffect(() => {
    if (page !== "Quiz Attempt" || !activeAttempt || attemptResult) return;
    const timer = window.setInterval(() => {
      const startedAt = activeAttempt.started_at ? new Date(activeAttempt.started_at).getTime() : Date.now();
      const duration = Number(activeAttempt.duration_minutes || selectedQuiz?.duration_minutes || 1) * 60;
      const next = Math.max(0, Math.ceil((startedAt + duration * 1000 - Date.now()) / 1000));
      setRemainingSeconds(next);
      if (next <= 0) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [page, activeAttempt, attemptResult, selectedQuiz]);

  useEffect(() => {
    if (page === "Quiz Attempt" && remainingSeconds === 0 && activeAttempt && !attemptResult && !attemptBusy) {
      submitQuizAttempt(true);
    }
  }, [remainingSeconds, page, activeAttempt, attemptResult, attemptBusy]);

  useEffect(() => {
    if (page !== "Quiz Attempt" || !activeAttempt) return;
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        setViolationCount(count => count + 1);
        logProctorEvent("tab_hidden", { message: "The quiz tab became hidden." });
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [page, activeAttempt]);

  function formatTime(seconds) {
    const mins = Math.floor(seconds / 60).toString().padStart(2, "0");
    const secs = (seconds % 60).toString().padStart(2, "0");
    return `${mins}:${secs}`;
  }

  // PERFORMANCE, RESULTS HISTORY AND LEADERBOARD
  async function loadPerformanceData() {
    if (!user || !supabase) return;
    setPerformanceLoading(true);
    setPerformanceError("");
    try {
      if (page === "Leaderboard") {
        const { data, error } = await supabase.rpc("get_quizverse_leaderboard", { p_limit: 50 });
        if (error) throw error;
        setLeaderboardRows(data || []);
        return;
      }

      let attemptQuery = supabase
        .from("attempts")
        .select("id, quiz_id, student_id, score, max_score, status, started_at, submitted_at")
        .order("submitted_at", { ascending: false });

      if (role === "student") {
        attemptQuery = attemptQuery.eq("student_id", user.id);
      } else {
        const ownedQuizIds = quizzes.map(quiz => quiz.id);
        if (!ownedQuizIds.length) {
          setPerformanceRows([]);
          return;
        }
        attemptQuery = attemptQuery.in("quiz_id", ownedQuizIds);
      }

      const { data: attempts, error: attemptError } = await attemptQuery;
      if (attemptError) throw attemptError;
      const rows = attempts || [];
      const quizIds = [...new Set(rows.map(row => row.quiz_id).filter(Boolean))];
      const studentIds = [...new Set(rows.map(row => row.student_id).filter(Boolean))];

      const [{ data: quizData, error: quizError }, { data: profileData, error: profileError }] = await Promise.all([
        quizIds.length ? supabase.from("quizzes").select("id, title, subject, teacher_id").in("id", quizIds) : Promise.resolve({ data: [], error: null }),
        role === "teacher" && studentIds.length ? supabase.from("profiles").select("id, full_name").in("id", studentIds) : Promise.resolve({ data: [], error: null })
      ]);
      if (quizError) throw quizError;
      const quizMap = new Map((quizData || []).map(item => [item.id, item]));
      const profileMap = new Map((profileData || []).map(item => [item.id, item]));
      setPerformanceRows(rows.map(row => ({
        ...row,
        quiz_title: quizMap.get(row.quiz_id)?.title || "Quiz",
        subject: quizMap.get(row.quiz_id)?.subject || "General",
        student_name: profileMap.get(row.student_id)?.full_name || "Student",
        percentage: Number(row.max_score) > 0 ? (Number(row.score || 0) / Number(row.max_score)) * 100 : 0
      })));
    } catch (err) {
      console.error("Performance data error:", err);
      setPerformanceError(err.message || "Could not load performance data.");
    } finally {
      setPerformanceLoading(false);
    }
  }

  useEffect(() => {
    if (user && ["Leaderboard", "Analytics", "Results History"].includes(page)) {
      loadPerformanceData();
    }
  }, [user, role, page, quizzes]);

  // OPEN SELECTED QUIZ
  function openQuiz(quiz) {
    setSelectedQuiz(quiz);
    setPage("Quiz Details");
  }

  const navigation = [
    { name: "Overview", icon: Home },
    { name: "My Quizzes", icon: BookOpen },
    { name: "Leaderboard", icon: Trophy },
    { name: "Analytics", icon: BarChart3 },
    { name: "Results History", icon: Clock3 },
    { name: "Achievements", icon: Award }
  ];

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-logo"><Brain size={40} /></div>
        <h2>Entering QuizVerse...</h2>
        <p>Byte is preparing your workspace 🤖</p>
      </div>
    );
  }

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
              <div>
                <strong>Instant results</strong>
                <small>Every challenge counts!</small>
              </div>
            </div>

            <div className="floating-card card-bottom">
              <span>🏆</span>
              <div>
                <strong>Level up!</strong>
                <small>Your journey starts here.</small>
              </div>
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
            <Feature
              icon={<GraduationCap />}
              title="Teacher Portal"
              text="Create quizzes, manage students and monitor performance."
            />
            <Feature
              icon={<Zap />}
              title="Instant Results"
              text="Get scores and performance insights immediately."
            />
            <Feature
              icon={<ShieldCheck />}
              title="Smart Proctoring"
              text="Browser-based examination monitoring."
            />
            <Feature
              icon={<Trophy />}
              title="Leaderboard"
              text="Earn XP, unlock achievements and compete."
            />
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
              <p>
                Create examinations, manage questions and view student results.
              </p>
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
              <p>
                Join quizzes, earn rewards and climb the leaderboard.
              </p>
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
              <button
                className="modal-close"
                onClick={() => setShowAuth(false)}
              >
                <X />
              </button>

              <div className="auth-mascot">🤖</div>

              <span className="welcome-tag">
                <Sparkles size={13} /> WELCOME TO QUIZVERSE
              </span>

              <h2>
                {authMode === "login"
                  ? "Welcome back!"
                  : "Join the adventure."}
              </h2>

              <p>Sign in and get ready to level up.</p>

              <div className="auth-tabs">
                <button
                  className={role === "student" ? "active" : ""}
                  onClick={() => {
                    setRole("student");
                    setError("");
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
                      onChange={e =>
                        setForm({ ...form, name: e.target.value })
                      }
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
                    onChange={e =>
                      setForm({ ...form, email: e.target.value })
                    }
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
                    onChange={e =>
                      setForm({ ...form, password: e.target.value })
                    }
                    placeholder="At least 6 characters"
                  />
                </label>

                {error && <p className="auth-error">{error}</p>}
                {message && <p className="auth-success">{message}</p>}

                <button
                  className="btn-primary auth-submit"
                  disabled={authLoading}
                >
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
                      setAuthMode(
                        authMode === "login" ? "signup" : "login"
                      );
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

          <button
            className="mobile-close"
            onClick={() => setMenuOpen(false)}
          >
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
            className={`side-link ${
              page === item.name ? "selected" : ""
            }`}
            onClick={() => {
              setPage(item.name);
              setSelectedQuiz(null);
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
        <div
          className="mobile-overlay"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <main className="dashboard">
        <header className="dashboard-header">
          <button
            className="mobile-menu"
            onClick={() => setMenuOpen(true)}
          >
            <Menu />
          </button>

          <div>
            <small>WORKSPACE / {role.toUpperCase()}</small>
            <h2>{page}</h2>
          </div>

          <div className="header-right">
            <div className="online-status">
              <span /> System online
            </div>

            <button className="icon-button">
              <CircleHelp />
            </button>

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
            <Stat
              icon={<BookOpen />}
              label="Available quizzes"
              value={quizzes.length}
            />
            <Stat icon={<Trophy />} label="XP earned" value="0" />
            <Stat icon={<Activity />} label="Average score" value="--" />
            <Stat icon={<Clock3 />} label="Time invested" value="0h" />
          </div>

          <div className="content-grid">
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h3>
                    {page === "Quiz Details"
                      ? "Quiz details"
                      : role === "teacher"
                        ? "Manage your quizzes"
                        : "Explore quizzes"}
                  </h3>

                  <p>Live data from your QuizVerse database</p>
                </div>

                {role === "teacher" && page !== "Quiz Details" && (
                  <button
                    className="btn-primary small"
                    onClick={() => {
                      resetBuilder();
                      setPage("Create Quiz");
                    }}
                  >
                    <Plus size={16} /> Create quiz
                  </button>
                )}
              </div>

              {/* LEADERBOARD */}
              {page === "Leaderboard" ? (
                <div style={{ display: "grid", gap: 14 }}>
                  <section style={builderCard}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                      <div><h2 style={{ margin: 0 }}>🏆 QuizVerse Leaderboard</h2><p style={{ color: "#a5a0b8", marginBottom: 0 }}>Ranked by average percentage across submitted quizzes.</p></div>
                      <button className="btn-outline" onClick={loadPerformanceData}><RefreshCw size={14} /> Refresh</button>
                    </div>
                  </section>
                  {performanceLoading ? <p>Loading leaderboard...</p> : performanceError ? <p className="auth-error">{performanceError}</p> : leaderboardRows.length === 0 ? <div className="empty-state"><Trophy size={32}/><h3>No rankings yet</h3><p>Complete and submit a quiz to appear here.</p></div> : leaderboardRows.map((row, index) => (
                    <section key={`${row.rank}-${row.student_name}`} style={{ ...builderCard, display: "grid", gridTemplateColumns: "54px 1fr auto", alignItems: "center", gap: 12 }}>
                      <div style={{ fontSize: 24, fontWeight: 800, color: index < 3 ? "#fbbf24" : "#c4b5fd" }}>#{row.rank}</div>
                      <div><strong>{row.student_name}</strong><small style={{ display: "block", color: "#a5a0b8" }}>{row.quizzes_completed} quizzes completed</small></div>
                      <strong style={{ color: "#c4b5fd", fontSize: 18 }}>{Number(row.average_percentage || 0).toFixed(1)}%</strong>
                    </section>
                  ))}
                </div>

              /* ACTIVE QUIZ ATTEMPT */
              ) : page === "Quiz Attempt" && activeAttempt ? (
                <div style={{ display: "grid", gap: 18 }}>
                  <section style={{ ...builderCard, position: "sticky", top: 8, zIndex: 2 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                      <div>
                        <small style={{ color: "#a5a0b8" }}>EXAM IN PROGRESS</small>
                        <h2 style={{ margin: "5px 0 0" }}>{selectedQuiz?.title}</h2>
                      </div>
                      <div style={{ fontSize: 25, fontWeight: 800, color: remainingSeconds < 60 ? "#fb7185" : "#c4b5fd", fontVariantNumeric: "tabular-nums" }}>
                        <Clock3 size={19} style={{ verticalAlign: "-3px", marginRight: 7 }} />{formatTime(remainingSeconds)}
                      </div>
                    </div>
                    <p style={{ color: "#a5a0b8", marginBottom: 0 }}>Answer every question, then submit before the timer ends. Leaving this tab may be recorded.</p>
                  </section>

                  {attemptQuestions.map((question, index) => {
                    const questionId = question.id || question.question_id;
                    const options = Array.isArray(question.options) ? question.options : [];
                    return (
                      <section key={questionId} style={builderCard}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                          <h3 style={{ marginTop: 0 }}>Question {index + 1}</h3>
                          <span className="status">{question.points || 1} mark{Number(question.points || 1) === 1 ? "" : "s"}</span>
                        </div>
                        <p style={{ fontSize: 17, lineHeight: 1.6 }}>{question.prompt}</p>
                        <div style={{ display: "grid", gap: 10 }}>
                          {options.map((option, optionIndex) => (
                            <label key={optionIndex} style={{ display: "flex", alignItems: "center", gap: 12, padding: 14, borderRadius: 12, border: `1px solid ${answers[questionId] === option ? "#a78bfa" : "rgba(167,139,250,.2)"}`, background: answers[questionId] === option ? "rgba(139,92,246,.16)" : "#11101e", cursor: "pointer" }}>
                              <input type="radio" name={`answer-${questionId}`} checked={answers[questionId] === option} onChange={() => setAnswers(current => ({ ...current, [questionId]: option }))} />
                              <span>{String.fromCharCode(65 + optionIndex)}. {option}</span>
                            </label>
                          ))}
                        </div>
                      </section>
                    );
                  })}

                  <section style={{ ...builderCard, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                    <div><strong>{Object.keys(answers).length} / {attemptQuestions.length}</strong><small style={{ display: "block", color: "#a5a0b8" }}>Questions answered · {violationCount} tab switch event(s) recorded</small></div>
                    <button className="btn-primary" disabled={attemptBusy} onClick={() => submitQuizAttempt(false)}>
                      {attemptBusy ? "Submitting..." : "Submit quiz"} <ChevronRight size={17} />
                    </button>
                  </section>
                  {attemptError && <p className="auth-error" role="alert">{attemptError}</p>}
                </div>

              /* QUIZ RESULT */
              ) : page === "Quiz Result" && attemptResult ? (
                <section style={{ ...builderCard, textAlign: "center", padding: 34 }}>
                  <div style={{ fontSize: 54 }}>🏆</div>
                  <span className="welcome-tag">QUIZ COMPLETED</span>
                  <h2 style={{ fontSize: 30 }}>{selectedQuiz?.title || "Your result"}</h2>
                  <div style={{ fontSize: 54, fontWeight: 800, color: "#c4b5fd", margin: "20px 0 5px" }}>{Number(attemptResult.score || 0)} / {Number(attemptResult.max_score || 0)}</div>
                  <h3 style={{ color: "#a78bfa", marginTop: 0 }}>{Number(attemptResult.percentage || 0).toFixed(1)}%</h3>
                  <p style={{ color: "#a5a0b8" }}>{message || "Your result has been saved."}</p>
                  <button className="btn-primary" onClick={() => { setActiveAttempt(null); setAttemptQuestions([]); setAnswers({}); setAttemptResult(null); setSelectedQuiz(null); setPage("My Quizzes"); setMessage(""); fetchQuizzes(); }}>
                    Back to quizzes <ChevronRight size={17} />
                  </button>
                </section>

              /* QUIZ DETAILS */
              ) : page === "Quiz Details" && selectedQuiz ? (
                <div style={{ display: "grid", gap: 18 }}>
                  <button
                    className="btn-outline"
                    onClick={() => setPage("My Quizzes")}
                    style={{ justifySelf: "start" }}
                  >
                    <ArrowLeft size={16} /> Back to quizzes
                  </button>

                  <section style={builderCard}>
                    <div style={{ fontSize: 42, marginBottom: 12 }}>📝</div>

                    <span className={`status ${selectedQuiz.status}`}>
                      {selectedQuiz.status}
                    </span>

                    <h2 style={{ marginBottom: 8 }}>
                      {selectedQuiz.title}
                    </h2>

                    <p style={{ color: "#a5a0b8" }}>
                      {selectedQuiz.description ||
                        "No additional description provided."}
                    </p>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit,minmax(130px,1fr))",
                        gap: 12,
                        marginTop: 24
                      }}
                    >
                      <DetailItem
                        label="Subject"
                        value={selectedQuiz.subject || "General"}
                      />
                      <DetailItem
                        label="Duration"
                        value={`${selectedQuiz.duration_minutes} minutes`}
                      />
                      <DetailItem
                        label="Total marks"
                        value={selectedQuiz.total_points ?? 0}
                      />
                      <DetailItem
                        label="Maximum attempts"
                        value={selectedQuiz.max_attempts ?? 1}
                      />
                    </div>

                    {selectedQuiz.starts_at && (
                      <p style={{ color: "#c4b5fd", marginTop: 18 }}>
                        Starts: {new Date(selectedQuiz.starts_at).toLocaleString()}
                      </p>
                    )}

                    {selectedQuiz.ends_at && (
                      <p style={{ color: "#c4b5fd" }}>
                        Ends: {new Date(selectedQuiz.ends_at).toLocaleString()}
                      </p>
                    )}

                    {role === "student" ? (
                      <div style={{ marginTop: 25 }}>
                        <button
                          className="btn-primary"
                          onClick={startQuizAttempt}
                          disabled={attemptBusy}
                        >
                          {attemptBusy ? "Starting quiz..." : "Start quiz"} <ChevronRight size={17} />
                        </button>

                        {attemptError && (
                          <p className="auth-error" style={{ marginTop: 14 }} role="alert">{attemptError}</p>
                        )}
                        {message && (
                          <p className="auth-success" style={{ marginTop: 14 }}>{message}</p>
                        )}

                        <p style={{ color: "#9993ad", marginTop: 14 }}>
                          Your attempt will be recorded and timed when you start. Your attempt limit is enforced by the database.
                        </p>
                      </div>
                    ) : (
                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 20 }}>
                        <button className="btn-primary" onClick={() => loadTeacherQuestions(selectedQuiz)}>
                          <BookOpen size={16} /> View questions & answers
                        </button>
                        <button className="btn-outline" onClick={() => loadQuizForEditing(selectedQuiz)}>
                          <Save size={16} /> Edit quiz
                        </button>
                        <button className="btn-outline" onClick={() => deleteTeacherQuiz(selectedQuiz)}>
                          <Trash2 size={16} /> Delete quiz
                        </button>
                      </div>
                    )}
                  </section>
                </div>

              /* TEACHER QUESTION VIEW */
              ) : page === "Quiz Questions" && role === "teacher" ? (
                <div style={{ display: "grid", gap: 16 }}>
                  <button className="btn-outline" onClick={() => setPage("Quiz Details")} style={{ justifySelf: "start" }}>
                    <ArrowLeft size={16} /> Back to quiz
                  </button>
                  <section style={builderCard}>
                    <h2 style={{ marginTop: 0 }}>{selectedQuiz?.title || "Quiz questions"}</h2>
                    <p style={{ color: "#a5a0b8" }}>Teacher-only view. Correct answers and explanations are not shown to students.</p>
                  </section>
                  {teacherQuestionsLoading ? (
                    <section style={builderCard}>Loading questions...</section>
                  ) : teacherQuestionsError ? (
                    <p className="auth-error" role="alert">{teacherQuestionsError}</p>
                  ) : teacherQuestions.length === 0 ? (
                    <section style={builderCard}>No questions found for this quiz.</section>
                  ) : teacherQuestions.map((question, index) => {
                    const options = Array.isArray(question.options) ? question.options : [];
                    return (
                      <section key={question.id} style={builderCard}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                          <h3 style={{ marginTop: 0 }}>Question {index + 1}</h3>
                          <span className="status">{question.points || 1} mark(s)</span>
                        </div>
                        <p style={{ fontSize: 17, lineHeight: 1.6 }}>{question.prompt}</p>
                        <div style={{ display: "grid", gap: 9 }}>
                          {options.map((option, optionIndex) => {
                            const correct = question.answerKey?.correct_option === option;
                            return (
                              <div key={optionIndex} style={{
                                padding: 12, borderRadius: 10,
                                border: `1px solid ${correct ? "#34d399" : "rgba(167,139,250,.18)"}`,
                                background: correct ? "rgba(52,211,153,.10)" : "#11101e"
                              }}>
                                {String.fromCharCode(65 + optionIndex)}. {option}
                                {correct && <strong style={{ color: "#34d399", marginLeft: 8 }}>✓ Correct answer</strong>}
                              </div>
                            );
                          })}
                        </div>
                        <div style={{ marginTop: 14, padding: 13, borderRadius: 10, background: "#11101e" }}>
                          <strong style={{ color: "#c4b5fd" }}>Explanation</strong>
                          <p style={{ marginBottom: 0, color: "#d6d3e1" }}>{question.answerKey?.explanation || "No explanation added."}</p>
                        </div>
                        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
                          <button className="btn-outline" onClick={() => deleteTeacherQuestion(question.id)}>
                            <Trash2 size={15} /> Delete question
                          </button>
                        </div>
                      </section>
                    );
                  })}
                  <button className="btn-primary" onClick={() => loadQuizForEditing(selectedQuiz)}>
                    <Save size={16} /> Edit all questions
                  </button>
                </div>

              /* TEACHER QUIZ BUILDER */
              ) : page === "Create Quiz" && role === "teacher" ? (
                <div style={{ display: "grid", gap: 18, maxWidth: 1000 }}>
                  <button
                    className="btn-outline"
                    onClick={() => setPage(editingQuizId ? "Quiz Details" : "Overview")}
                  >
                    <ArrowLeft size={16} /> Back to dashboard
                  </button>

                  <section style={builderCard}>
                    <h2 style={{ marginTop: 0 }}>{editingQuizId ? "Edit quiz" : "Create a quiz"}</h2>
                    <p style={{ color: "#a5a0b8" }}>
                      Set quiz details, timing and attempt rules.
                    </p>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit,minmax(210px,1fr))",
                        gap: 14
                      }}
                    >
                      <label style={builderLabel}>
                        Quiz title *
                        <input
                          style={builderInput}
                          value={quizForm.title}
                          onChange={e =>
                            setQuizForm({
                              ...quizForm,
                              title: e.target.value
                            })
                          }
                          placeholder="e.g. Data Structures Unit 1"
                        />
                      </label>

                      <label style={builderLabel}>
                        Subject *
                        <input
                          style={builderInput}
                          value={quizForm.subject}
                          onChange={e =>
                            setQuizForm({
                              ...quizForm,
                              subject: e.target.value
                            })
                          }
                          placeholder="e.g. Computer Science"
                        />
                      </label>

                      <label style={builderLabel}>
                        Duration (minutes) *
                        <input
                          style={builderInput}
                          type="number"
                          min="1"
                          value={quizForm.duration_minutes}
                          onChange={e =>
                            setQuizForm({
                              ...quizForm,
                              duration_minutes: e.target.value
                            })
                          }
                        />
                      </label>

                      <label style={builderLabel}>
                        Maximum attempts *
                        <input
                          style={builderInput}
                          type="number"
                          min="1"
                          value={quizForm.max_attempts}
                          onChange={e =>
                            setQuizForm({
                              ...quizForm,
                              max_attempts: e.target.value
                            })
                          }
                        />
                      </label>

                      <label style={builderLabel}>
                        Starts at (optional)
                        <input
                          style={builderInput}
                          type="datetime-local"
                          value={quizForm.starts_at}
                          onChange={e =>
                            setQuizForm({
                              ...quizForm,
                              starts_at: e.target.value
                            })
                          }
                        />
                      </label>

                      <label style={builderLabel}>
                        Ends at (optional)
                        <input
                          style={builderInput}
                          type="datetime-local"
                          value={quizForm.ends_at}
                          onChange={e =>
                            setQuizForm({
                              ...quizForm,
                              ends_at: e.target.value
                            })
                          }
                        />
                      </label>
                    </div>

                    <label style={{ ...builderLabel, marginTop: 14 }}>
                      Description
                      <textarea
                        style={{ ...builderInput, minHeight: 80 }}
                        value={quizForm.description}
                        onChange={e =>
                          setQuizForm({
                            ...quizForm,
                            description: e.target.value
                          })
                        }
                        placeholder="What should students know about this quiz?"
                      />
                    </label>

                    <label
                      style={{
                        display: "flex",
                        gap: 10,
                        alignItems: "center",
                        marginTop: 14,
                        color: "#ddd6fe"
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={quizForm.shuffle_questions}
                        onChange={e =>
                          setQuizForm({
                            ...quizForm,
                            shuffle_questions: e.target.checked
                          })
                        }
                      />
                      Shuffle question order
                    </label>
                  </section>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                      flexWrap: "wrap"
                    }}
                  >
                    <div>
                      <h2 style={{ margin: 0 }}>Questions</h2>
                      <p style={{ color: "#a5a0b8" }}>
                        Four options per question. Select the correct answer.
                      </p>
                    </div>

                    <strong style={{ color: "#c4b5fd" }}>
                      {questions.length} questions · {totalPoints} marks
                    </strong>
                  </div>

                  {questions.map((question, index) => (
                    <section key={question.id} style={builderCard}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: 14
                        }}
                      >
                        <h3 style={{ margin: 0 }}>
                          Question {index + 1}
                        </h3>

                        <button
                          className="btn-outline"
                          disabled={questions.length === 1}
                          onClick={() =>
                            setQuestions(current =>
                              current.filter(item => item.id !== question.id)
                            )
                          }
                        >
                          <Trash2 size={15} /> Remove
                        </button>
                      </div>

                      <label style={builderLabel}>
                        Question text *
                        <textarea
                          style={{ ...builderInput, minHeight: 75 }}
                          value={question.prompt}
                          onChange={e =>
                            updateQuestion(
                              question.id,
                              "prompt",
                              e.target.value
                            )
                          }
                          placeholder="Type your question..."
                        />
                      </label>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns:
                            "repeat(auto-fit,minmax(220px,1fr))",
                          gap: 12,
                          marginTop: 14
                        }}
                      >
                        {question.options.map((option, optionIndex) => (
                          <label
                            key={optionIndex}
                            style={{
                              ...builderLabel,
                              color: "#ddd6fe"
                            }}
                          >
                            <span>
                              <input
                                type="radio"
                                name={`correct-${question.id}`}
                                checked={
                                  question.correctIndex === optionIndex
                                }
                                onChange={() =>
                                  updateQuestion(
                                    question.id,
                                    "correctIndex",
                                    optionIndex
                                  )
                                }
                              />
                              {" "}Option {String.fromCharCode(65 + optionIndex)}
                              {question.correctIndex === optionIndex
                                ? " (correct)"
                                : ""}
                            </span>

                            <input
                              style={builderInput}
                              value={option}
                              onChange={e =>
                                updateOption(
                                  question.id,
                                  optionIndex,
                                  e.target.value
                                )
                              }
                              placeholder={`Option ${String.fromCharCode(
                                65 + optionIndex
                              )}`}
                            />
                          </label>
                        ))}
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "minmax(120px,180px) 1fr",
                          gap: 12,
                          marginTop: 14
                        }}
                      >
                        <label style={builderLabel}>
                          Marks *
                          <input
                            style={builderInput}
                            type="number"
                            min="1"
                            value={question.points}
                            onChange={e =>
                              updateQuestion(
                                question.id,
                                "points",
                                e.target.value
                              )
                            }
                          />
                        </label>

                        <label style={builderLabel}>
                          Explanation (optional)
                          <input
                            style={builderInput}
                            value={question.explanation}
                            onChange={e =>
                              updateQuestion(
                                question.id,
                                "explanation",
                                e.target.value
                              )
                            }
                            placeholder="Why is this answer correct?"
                          />
                        </label>
                      </div>
                    </section>
                  ))}

                  <button
                    className="btn-outline"
                    onClick={() =>
                      setQuestions(current => [
                        ...current,
                        blankQuestion()
                      ])
                    }
                  >
                    <Plus size={16} /> Add another question
                  </button>

                  <section
                    style={{
                      ...builderCard,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 14,
                      flexWrap: "wrap"
                    }}
                  >
                    <div>
                      <small style={{ color: "#a5a0b8" }}>TOTAL MARKS</small>
                      <h2 style={{ margin: 0, color: "#c4b5fd" }}>
                        {totalPoints}
                      </h2>
                    </div>

                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <button
                        className="btn-outline"
                        disabled={builderBusy}
                        onClick={() => saveQuiz("draft")}
                      >
                        <Save size={16} /> Save draft
                      </button>

                      <button
                        className="btn-primary"
                        disabled={builderBusy}
                        onClick={() => saveQuiz("published")}
                      >
                        <Send size={16} />
                        {builderBusy ? "Saving..." : editingQuizId ? "Update & publish" : "Publish quiz"}
                      </button>
                    </div>
                  </section>

                  {builderError && (
                    <p className="auth-error" role="alert">
                      {builderError}
                    </p>
                  )}

                  {builderMessage && (
                    <p className="auth-success" role="status">
                      {builderMessage}
                    </p>
                  )}

                  <small style={{ color: "#9993ad" }}>
                    Correct answers are stored separately in the teacher-only answer-key table.
                  </small>
                </div>

              /* ANALYTICS AND ACHIEVEMENTS */
              ) : page === "Analytics" ? (
                <div style={{ display: "grid", gap: 16 }}>
                  {performanceLoading ? <p>Loading analytics...</p> : performanceError ? <p className="auth-error">{performanceError}</p> : (() => {
                    const completed = performanceRows.filter(row => row.submitted_at);
                    const average = completed.length ? completed.reduce((sum, row) => sum + row.percentage, 0) / completed.length : 0;
                    const best = completed.length ? Math.max(...completed.map(row => row.percentage)) : 0;
                    const totalScore = completed.reduce((sum, row) => sum + Number(row.score || 0), 0);
                    const maxScore = completed.reduce((sum, row) => sum + Number(row.max_score || 0), 0);
                    return <>
                      <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))" }}>
                        <Stat icon={<BookOpen/>} label={role === "teacher" ? "Attempts received" : "Quizzes completed"} value={completed.length}/>
                        <Stat icon={<Activity/>} label="Average score" value={`${average.toFixed(1)}%`}/>
                        <Stat icon={<Trophy/>} label="Best score" value={`${best.toFixed(1)}%`}/>
                        <Stat icon={<Award/>} label="Points earned" value={`${totalScore}/${maxScore}`}/>
                      </div>
                      <section style={builderCard}>
                        <h3 style={{ marginTop: 0 }}>{role === "teacher" ? "Quiz performance" : "Your recent performance"}</h3>
                        {completed.length === 0 ? <p style={{ color: "#a5a0b8" }}>No submitted quiz results yet.</p> : completed.slice(0, 10).map(row => (
                          <div key={row.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "13px 0", borderBottom: "1px solid rgba(167,139,250,.14)" }}>
                            <div><strong>{row.quiz_title}</strong><small style={{ display: "block", color: "#a5a0b8" }}>{role === "teacher" ? row.student_name : row.subject} · {row.submitted_at ? new Date(row.submitted_at).toLocaleDateString() : "In progress"}</small></div>
                            <strong style={{ color: "#c4b5fd" }}>{Number(row.score || 0)}/{Number(row.max_score || 0)} ({row.percentage.toFixed(1)}%)</strong>
                          </div>
                        ))}
                      </section>
                    </>;
                  })()}
                </div>
              ) : page === "Results History" ? (
                <div style={{ display: "grid", gap: 12 }}>
                  {performanceLoading ? <p>Loading results history...</p> : performanceError ? <p className="auth-error">{performanceError}</p> : performanceRows.filter(row => row.submitted_at).length === 0 ? <div className="empty-state"><Clock3 size={32}/><h3>No results yet</h3><p>Your submitted quiz results will appear here.</p></div> : performanceRows.filter(row => row.submitted_at).map(row => (
                    <section key={row.id} style={{ ...builderCard, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                      <div><strong>{row.quiz_title}</strong><small style={{ display: "block", color: "#a5a0b8" }}>{row.subject} · {new Date(row.submitted_at).toLocaleString()}</small></div>
                      <div style={{ textAlign: "right" }}><strong style={{ color: "#c4b5fd", fontSize: 19 }}>{Number(row.score || 0)}/{Number(row.max_score || 0)}</strong><small style={{ display: "block", color: "#a5a0b8" }}>{row.percentage.toFixed(1)}%</small></div>
                    </section>
                  ))}
                </div>
              ) : page === "Achievements" ? (() => {
                const completed = performanceRows.filter(row => row.submitted_at);
                const average = completed.length
                  ? completed.reduce((sum, row) => sum + Number(row.percentage || 0), 0) / completed.length
                  : 0;
                const perfectCount = completed.filter(row => Number(row.percentage) >= 100).length;
                const definitions = [
                  { id: "first", title: "First Steps", description: "Complete your first quiz.", icon: "🌱", target: 1, progress: completed.length, points: 10, unlocked: completed.length >= 1, progressLabel: `${Math.min(completed.length, 1)} / 1 quiz` },
                  { id: "perfect", title: "Perfect Score", description: "Earn 100% in at least one quiz.", icon: "💯", target: 1, progress: perfectCount, points: 25, unlocked: perfectCount >= 1, progressLabel: `${Math.min(perfectCount, 1)} / 1 perfect score` },
                  { id: "enthusiast", title: "Quiz Enthusiast", description: "Complete five quizzes.", icon: "🔥", target: 5, progress: completed.length, points: 30, unlocked: completed.length >= 5, progressLabel: `${Math.min(completed.length, 5)} / 5 quizzes` },
                  { id: "achiever", title: "High Achiever", description: "Maintain an average score of 80% or higher.", icon: "🎯", target: 80, progress: average, points: 40, unlocked: completed.length > 0 && average >= 80, progressLabel: `${average.toFixed(1)}% / 80% average` },
                  { id: "master", title: "Quiz Master", description: "Complete ten quizzes.", icon: "👑", target: 10, progress: completed.length, points: 75, unlocked: completed.length >= 10, progressLabel: `${Math.min(completed.length, 10)} / 10 quizzes` }
                ];
                const earned = definitions.filter(item => item.unlocked);
                const rewardPoints = earned.reduce((sum, item) => sum + item.points, 0);
                return (
                  <div style={{ display: "grid", gap: 16 }}>
                    <section style={{ ...builderCard, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
                      <div>
                        <span className="welcome-tag"><Award size={14}/> YOUR MILESTONES</span>
                        <h2 style={{ margin: "10px 0 5px" }}>Your achievements</h2>
                        <p style={{ color: "#a5a0b8", margin: 0 }}>Every completed quiz brings you closer to a new badge.</p>
                      </div>
                      <div style={{ textAlign: "center", padding: "14px 22px", borderRadius: 14, background: "rgba(139,92,246,.13)", border: "1px solid rgba(167,139,250,.25)" }}>
                        <div style={{ fontSize: 30 }}>🏆</div>
                        <strong style={{ fontSize: 25, color: "#c4b5fd" }}>{rewardPoints} XP</strong>
                        <small style={{ display: "block", color: "#a5a0b8" }}>Reward points</small>
                      </div>
                    </section>

                    {performanceLoading ? (
                      <section style={builderCard}>Loading your achievements...</section>
                    ) : performanceError ? (
                      <section style={builderCard}><p className="auth-error">{performanceError}</p><button className="btn-outline" onClick={loadPerformanceData}><RefreshCw size={14}/> Try again</button></section>
                    ) : (
                      <>
                        <div className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))" }}>
                          <Stat icon={<Award/>} label="Badges unlocked" value={`${earned.length}/${definitions.length}`}/>
                          <Stat icon={<BookOpen/>} label="Quizzes completed" value={completed.length}/>
                          <Stat icon={<Trophy/>} label="Perfect scores" value={perfectCount}/>
                          <Stat icon={<Activity/>} label="Average score" value={`${average.toFixed(1)}%`}/>
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(235px,1fr))", gap: 14 }}>
                          {definitions.map(item => {
                            const percent = item.id === "achiever"
                              ? Math.min(100, (average / item.target) * 100)
                              : Math.min(100, (item.progress / item.target) * 100);
                            return (
                              <section key={item.id} style={{ ...builderCard, opacity: item.unlocked ? 1 : 0.78, borderColor: item.unlocked ? "rgba(167,139,250,.55)" : "rgba(167,139,250,.18)" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                                  <div style={{ fontSize: 38, filter: item.unlocked ? "none" : "grayscale(1)" }}>{item.icon}</div>
                                  <span className="status" style={{ color: item.unlocked ? "#34d399" : "#a5a0b8" }}>{item.unlocked ? "Unlocked" : "Locked"}</span>
                                </div>
                                <h3 style={{ margin: "12px 0 5px" }}>{item.title}</h3>
                                <p style={{ color: "#a5a0b8", minHeight: 42, margin: "0 0 14px" }}>{item.description}</p>
                                <div style={{ height: 8, borderRadius: 99, background: "#0e0d18", overflow: "hidden", marginBottom: 8 }}>
                                  <div style={{ height: "100%", width: `${percent}%`, borderRadius: 99, background: item.unlocked ? "#34d399" : "linear-gradient(90deg,#8b5cf6,#c4b5fd)", transition: "width .25s ease" }}/>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, color: "#a5a0b8", fontSize: 12 }}>
                                  <span>{item.progressLabel}</span><strong style={{ color: "#c4b5fd" }}>+{item.points} XP</strong>
                                </div>
                              </section>
                            );
                          })}
                        </div>
                        <section style={{ ...builderCard, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                          <div><strong>Keep learning, keep unlocking.</strong><p style={{ color: "#a5a0b8", margin: "5px 0 0" }}>Your badges update automatically when new quiz results are submitted.</p></div>
                          <button className="btn-outline" onClick={loadPerformanceData}><RefreshCw size={14}/> Refresh achievements</button>
                        </section>
                      </>
                    )}
                  </div>
                );
              })() : (

              /* QUIZ LIST */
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
                  <button
                    className="quiz-row"
                    key={quiz.id}
                    type="button"
                    onClick={() => openQuiz(quiz)}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      color: "inherit",
                      cursor: "pointer",
                      font: "inherit"
                    }}
                  >
                    <div className="quiz-icon">📝</div>

                    <div className="quiz-info">
                      <strong>{quiz.title}</strong>
                      <small>
                        {quiz.subject || "General"} ·{" "}
                        {quiz.duration_minutes} minutes
                      </small>
                    </div>

                    <span className={`status ${quiz.status}`}>
                      {quiz.status}
                    </span>

                    <ChevronRight size={17} />
                  </button>
                ))
              )}

              <button
                className="btn-outline"
                style={{ marginTop: 15 }}
                onClick={fetchQuizzes}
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

function DetailItem({ label, value }) {
  return (
    <div
      style={{
        background: "#11101e",
        border: "1px solid rgba(167,139,250,.18)",
        borderRadius: 12,
        padding: 14
      }}
    >
      <small style={{ color: "#a5a0b8" }}>{label}</small>
      <h3 style={{ margin: "8px 0 0", color: "#f8fafc" }}>
        {value}
      </h3>
    </div>
  );
}
