// quizzes-server/server.js
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config();

const app = express();
app.use(express.json());

// CORS
app.use(cors({
  origin: (process.env.CORS_ORIGIN || "http://localhost:5173").split(","),
  credentials: false
}));

// ---- DB ----
const MONGODB_URI = process.env.MONGODB_URI;
if (!MONGODB_URI) {
  console.error("Missing MONGODB_URI in .env");
  process.exit(1);
}
await mongoose.connect(MONGODB_URI);

// ---- Schemas ----
const QuizSchema = new mongoose.Schema({
  courseId: { type: String, index: true, required: true },
  title: { type: String, default: "New Quiz" },
  descriptionHtml: { type: String, default: "" },
  points: { type: Number, default: 0 },
  shuffleAnswers: { type: Boolean, default: true },
  timeLimitOn: { type: Boolean, default: false },
  timeLimitMins: { type: Number, default: 20 },
  availableDate: { type: Date, default: null },
  untilDate: { type: Date, default: null },
  dueDate: { type: Date, default: null },
  published: { type: Boolean, default: false },
}, { timestamps: true });

const QuestionSchema = new mongoose.Schema({
  quizId: { type: mongoose.Schema.Types.ObjectId, ref: "Quiz", index: true, required: true },
  type: { type: String, enum: ["multiple_choice", "true_false", "fill_blank"], default: "multiple_choice" },
  title: { type: String, default: "New Question" },
  promptHtml: { type: String, default: "" },
  points: { type: Number, default: 1 },
  // MC
  options: [{ text: String, isCorrect: Boolean }],
  // TF
  correctBoolean: { type: Boolean, default: null },
  // Fill blank
  blanks: [String],
}, { timestamps: true });

const Quiz = mongoose.model("Quiz", QuizSchema);
const Question = mongoose.model("Question", QuestionSchema);

// ---- Routes (match client exactly) ----

// LIST (sorted by availableDate, per rubric)
app.get("/api/courses/:courseId/quizzes", async (req, res) => {
  const list = await Quiz.find({ courseId: req.params.courseId })
    .sort({ availableDate: 1, createdAt: 1 });
  res.json(list);
});

// CREATE default and return it
app.post("/api/courses/:courseId/quizzes", async (req, res) => {
  const quiz = await Quiz.create({ courseId: req.params.courseId });
  res.json(quiz);
});

// QUIZ details
app.get("/api/quizzes/:id", async (req, res) => {
  const q = await Quiz.findById(req.params.id);
  if (!q) return res.status(404).json({ error: "Not found" });
  res.json(q);
});

// Update quiz
app.patch("/api/quizzes/:id", async (req, res) => {
  const patch = req.body || {};
  const q = await Quiz.findByIdAndUpdate(req.params.id, patch, { new: true });
  if (!q) return res.status(404).json({ error: "Not found" });
  res.json(q);
});

// Publish toggle
app.patch("/api/quizzes/:id/publish", async (req, res) => {
  const q = await Quiz.findByIdAndUpdate(req.params.id, { published: !!req.body.published }, { new: true });
  if (!q) return res.status(404).json({ error: "Not found" });
  res.json(q);
});

// Delete quiz (+ cascade questions)
app.delete("/api/quizzes/:id", async (req, res) => {
  await Question.deleteMany({ quizId: req.params.id });
  await Quiz.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});

// QUESTIONS
app.get("/api/quizzes/:id/questions", async (req, res) => {
  const qs = await Question.find({ quizId: req.params.id }).sort({ createdAt: 1 });
  res.json(qs);
});
app.post("/api/quizzes/:id/questions", async (req, res) => {
  const q = await Question.create({ quizId: req.params.id });
  res.json(q);
});
app.patch("/api/questions/:qid", async (req, res) => {
  const q = await Question.findByIdAndUpdate(req.params.qid, req.body || {}, { new: true });
  if (!q) return res.status(404).json({ error: "Not found" });
  res.json(q);
});
app.delete("/api/questions/:qid", async (req, res) => {
  await Question.findByIdAndDelete(req.params.qid);
  res.json({ ok: true });
});

// PREVIEW payload
app.get("/api/quizzes/:id/preview", async (req, res) => {
  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) return res.status(404).json({ error: "Not found" });
  const questions = await Question.find({ quizId: quiz._id }).sort({ createdAt: 1 });
  res.json({ quiz, questions });
});

// ---- Start ----
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Quizzes server running on ${PORT}`));
