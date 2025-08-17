import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import dotenv from "dotenv";
import { Quiz, Question } from "./models/quiz.js";

dotenv.config();
const app = express();

app.use(express.json());
app.use(cors({
  origin: (process.env.CORS_ORIGIN || "").split(",").map(s => s.trim()).filter(Boolean).length
    ? (process.env.CORS_ORIGIN || "").split(",").map(s => s.trim())
    : true,
  credentials: false,
}));

// --- super-simple header auth shim (same style as Pazza) ---
app.use((req, _res, next) => {
  req.user = { _id: req.header("x-user-id") || "demo-instructor-1", role: req.header("x-user-role") || "instructor" };
  req.courseId = req.header("x-course-id") || "CS3200-SP25";
  next();
});

// --- DB ---
const URI = process.env.MONGODB_URI;
if (!URI) throw new Error("Missing MONGODB_URI");
await mongoose.connect(URI);
console.log("Mongo connected");

// --- helpers ---
const isInstructor = (req) => req.user.role === "instructor";
async function recalcPoints(quizId) {
  const qs = await Question.find({ quizId });
  const total = qs.reduce((s, q) => s + (q.points || 0), 0);
  await Quiz.findByIdAndUpdate(quizId, { points: total });
}

// --- LIST (sorted by availableDate) ---
app.get("/api/courses/:courseId/quizzes", async (req, res) => {
  const filter = { courseId: req.params.courseId };
  if (!isInstructor(req)) filter.published = true;
  const list = await Quiz.find(filter).sort({ availableDate: 1, createdAt: 1 });
  res.json(list);
});

// --- CREATE (+ Quiz) ---
app.post("/api/courses/:courseId/quizzes", async (req, res) => {
  if (!isInstructor(req)) return res.status(403).json({ error: "Only instructors" });
  const quiz = await Quiz.create({
    courseId: req.params.courseId,
    ownerId: req.user._id,
    title: "New Quiz",
    availableDate: new Date(),
  });
  res.json(quiz);
});

// --- DELETE (3 dots) ---
app.delete("/api/quizzes/:quizId", async (req, res) => {
  if (!isInstructor(req)) return res.status(403).json({ error: "Only instructors" });
  await Question.deleteMany({ quizId: req.params.quizId });
  await Quiz.deleteOne({ _id: req.params.quizId });
  res.json({ ok: true });
});

// --- PUBLISH/UNPUBLISH (3 dots & details) ---
app.patch("/api/quizzes/:quizId/publish", async (req, res) => {
  if (!isInstructor(req)) return res.status(403).json({ error: "Only instructors" });
  const qz = await Quiz.findByIdAndUpdate(req.params.quizId, { published: !!req.body.published }, { new: true });
  res.json(qz);
});

// --- DETAILS (summary) ---
app.get("/api/quizzes/:quizId", async (req, res) => {
  const qz = await Quiz.findById(req.params.quizId);
  if (!qz) return res.status(404).json({ error: "Not found" });
  if (!qz.published && !isInstructor(req)) return res.status(403).json({ error: "Not available" });
  res.json(qz);
});

// --- UPDATE DETAILS (editor->Details) ---
app.patch("/api/quizzes/:quizId", async (req, res) => {
  if (!isInstructor(req)) return res.status(403).json({ error: "Only instructors" });
  const allow = ["title","descriptionHtml","shuffleAnswers","timeLimitOn","timeLimitMins","dueDate","availableDate","untilDate"];
  const patch = {};
  for (const k of allow) if (k in req.body) patch[k] = req.body[k];
  const qz = await Quiz.findByIdAndUpdate(req.params.quizId, patch, { new: true });
  res.json(qz);
});

// --- QUESTIONS (editor->Questions) ---
app.get("/api/quizzes/:quizId/questions", async (req, res) => {
  const qs = await Question.find({ quizId: req.params.quizId }).sort({ createdAt: 1 });
  res.json(qs);
});
app.post("/api/quizzes/:quizId/questions", async (req, res) => {
  if (!isInstructor(req)) return res.status(403).json({ error: "Only instructors" });
  const body = req.body || {};
  const q = await Question.create({
    quizId: req.params.quizId,
    type: body.type || "multiple_choice",
    title: body.title || "New Question",
    points: body.points ?? 1,
    promptHtml: body.promptHtml || "",
    options: body.options || [{ text: "Option A", isCorrect: true }, { text: "Option B", isCorrect: false }],
    correctBoolean: body.correctBoolean ?? true,
    blanks: body.blanks || [],
  });
  await recalcPoints(req.params.quizId);
  res.json(q);
});
app.patch("/api/questions/:questionId", async (req, res) => {
  if (!isInstructor(req)) return res.status(403).json({ error: "Only instructors" });
  const allow = ["type","title","points","promptHtml","options","correctBoolean","blanks"];
  const patch = {};
  for (const k of allow) if (k in req.body) patch[k] = req.body[k];
  const q = await Question.findByIdAndUpdate(req.params.questionId, patch, { new: true });
  if (q) await recalcPoints(q.quizId);
  res.json(q);
});
app.delete("/api/questions/:questionId", async (req, res) => {
  if (!isInstructor(req)) return res.status(403).json({ error: "Only instructors" });
  const q = await Question.findById(req.params.questionId);
  if (!q) return res.json({ ok: true });
  await Question.deleteOne({ _id: q._id });
  await recalcPoints(q.quizId);
  res.json({ ok: true });
});

// --- PREVIEW (quiz + questions) ---
app.get("/api/quizzes/:quizId/preview", async (req, res) => {
  const quiz = await Quiz.findById(req.params.quizId);
  if (!quiz) return res.status(404).json({ error: "Not found" });
  const questions = await Question.find({ quizId: quiz._id }).sort({ createdAt: 1 });
  res.json({ quiz, questions });
});

const port = process.env.PORT || 8081; // 8081 so it can run alongside Pazza (8080)
app.listen(port, () => console.log(`Quizzes server on ${port}`));
