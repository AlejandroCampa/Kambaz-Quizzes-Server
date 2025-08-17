import mongoose from "mongoose";

const OptionSchema = new mongoose.Schema({
  text: { type: String, required: true },
  isCorrect: { type: Boolean, default: false },
}, { _id: false });

const QuestionSchema = new mongoose.Schema({
  quizId: { type: mongoose.Schema.Types.ObjectId, ref: "Quiz", index: true, required: true },
  type: { type: String, enum: ["multiple_choice","true_false","fill_blank"], default: "multiple_choice" },
  title: { type: String, default: "New Question" },
  points: { type: Number, default: 1 },
  promptHtml: { type: String, default: "" },
  options: [OptionSchema],             // for MC
  correctBoolean: { type: Boolean, default: true }, // for TF
  blanks: [{ type: String }],          // acceptable answers for Fill-Blank
}, { timestamps: true });

const QuizSchema = new mongoose.Schema({
  courseId: { type: String, index: true, required: true },
  ownerId: { type: String, required: true },
  title: { type: String, default: "New Quiz" },
  descriptionHtml: { type: String, default: "" },
  published: { type: Boolean, default: false },
  points: { type: Number, default: 0 }, // auto-calculated from questions
  shuffleAnswers: { type: Boolean, default: true },
  timeLimitOn: { type: Boolean, default: false },
  timeLimitMins: { type: Number, default: 20 },
  dueDate: { type: Date, default: null },
  availableDate: { type: Date, default: null },
  untilDate: { type: Date, default: null },
}, { timestamps: true });

export const Quiz = mongoose.model("Quiz", QuizSchema);
export const Question = mongoose.model("Question", QuestionSchema);
