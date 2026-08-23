require("dotenv").config();
import mongoose from "mongoose";
import QuizModel from "../models/quiz.model";
import PlanModel from "../models/plan.model";

// seeds sample quizzes + subscription plans.
// safe to re-run: skips documents whose title/name already exists.
const seed = async () => {
  await mongoose.connect(process.env.DB_URL as string);
  console.log("Connected to database");

  // ---------- plans ----------
  const plans = [
    {
      name: "Monthly Pro",
      description: "Full access to every quiz for one month.",
      price: 199,
      durationDays: 30,
      features: ["All premium quizzes", "Unlimited attempts", "Leaderboard ranking"],
      sortOrder: 1,
    },
    {
      name: "Quarterly Pro",
      description: "Three months of full access — save 15%.",
      price: 499,
      durationDays: 90,
      features: ["All premium quizzes", "Unlimited attempts", "Leaderboard ranking", "Priority support"],
      sortOrder: 2,
    },
    {
      name: "Yearly Pro",
      description: "A full year of preparation — best value.",
      price: 1499,
      durationDays: 365,
      features: ["All premium quizzes", "Unlimited attempts", "Leaderboard ranking", "Priority support", "Early access to new quizzes"],
      sortOrder: 3,
    },
  ];

  for (const plan of plans) {
    const exists = await PlanModel.findOne({ name: plan.name });
    if (!exists) {
      await PlanModel.create(plan);
      console.log(`Created plan: ${plan.name}`);
    }
  }

  // ---------- quizzes ----------
  const quizzes = [
    {
      title: "CEE Basics: Human Biology",
      description: "Fundamental human biology questions frequently asked in CEE.",
      category: "Biology",
      examType: "MBBS/CEE",
      difficulty: "easy",
      durationMinutes: 10,
      isPremium: false,
      questions: [
        {
          questionText: "Which organelle is known as the powerhouse of the cell?",
          options: ["Ribosome", "Mitochondria", "Nucleus", "Golgi apparatus"],
          correctIndex: 1,
          explanation: "Mitochondria produce ATP, the energy currency of the cell.",
          marks: 1,
        },
        {
          questionText: "How many chambers does the human heart have?",
          options: ["2", "3", "4", "5"],
          correctIndex: 2,
          explanation: "The heart has two atria and two ventricles.",
          marks: 1,
        },
        {
          questionText: "Which blood cells help fight infection?",
          options: ["Red blood cells", "Platelets", "White blood cells", "Plasma cells only"],
          correctIndex: 2,
          explanation: "White blood cells (leukocytes) defend the body against infection.",
          marks: 1,
        },
        {
          questionText: "The basic structural unit of the nervous system is:",
          options: ["Neuron", "Nephron", "Alveolus", "Axon only"],
          correctIndex: 0,
          explanation: "Neurons transmit electrical and chemical signals.",
          marks: 1,
        },
        {
          questionText: "Insulin is produced by which organ?",
          options: ["Liver", "Pancreas", "Kidney", "Spleen"],
          correctIndex: 1,
          explanation: "Beta cells of the pancreatic islets produce insulin.",
          marks: 1,
        },
      ],
    },
    {
      title: "Physics: Mechanics Sprint",
      description: "Quick mechanics drill covering Newton's laws, work and energy.",
      category: "Physics",
      examType: "MBBS/CEE",
      difficulty: "medium",
      durationMinutes: 12,
      isPremium: false,
      questions: [
        {
          questionText: "Newton's second law states that force equals:",
          options: ["mass × velocity", "mass × acceleration", "mass / acceleration", "weight × time"],
          correctIndex: 1,
          explanation: "F = ma is Newton's second law of motion.",
          marks: 1,
        },
        {
          questionText: "The SI unit of work is:",
          options: ["Newton", "Joule", "Watt", "Pascal"],
          correctIndex: 1,
          explanation: "Work is measured in joules (J) = N·m.",
          marks: 1,
        },
        {
          questionText: "An object in free fall accelerates at approximately:",
          options: ["6.7 m/s²", "9.8 m/s²", "12 m/s²", "3.0 m/s²"],
          correctIndex: 1,
          explanation: "g ≈ 9.8 m/s² near Earth's surface.",
          marks: 1,
        },
        {
          questionText: "Momentum is defined as:",
          options: ["mass × velocity", "force × distance", "mass × acceleration", "energy / time"],
          correctIndex: 0,
          explanation: "p = mv.",
          marks: 1,
        },
      ],
    },
    {
      title: "Chemistry: Organic Essentials",
      description: "Core organic chemistry concepts for entrance preparation.",
      category: "Chemistry",
      examType: "MBBS/CEE",
      difficulty: "medium",
      durationMinutes: 12,
      isPremium: false,
      questions: [
        {
          questionText: "The general formula of alkanes is:",
          options: ["CnH2n", "CnH2n+2", "CnH2n-2", "CnHn"],
          correctIndex: 1,
          explanation: "Saturated hydrocarbons follow CnH2n+2.",
          marks: 1,
        },
        {
          questionText: "Which functional group characterizes alcohols?",
          options: ["-COOH", "-OH", "-CHO", "-NH2"],
          correctIndex: 1,
          explanation: "Alcohols contain the hydroxyl (-OH) group.",
          marks: 1,
        },
        {
          questionText: "Benzene has how many π electrons?",
          options: ["2", "4", "6", "8"],
          correctIndex: 2,
          explanation: "Benzene's aromatic ring contains 6 delocalized π electrons.",
          marks: 1,
        },
      ],
    },
    {
      title: "Full Mock: CEE Practice Set 01",
      description: "Timed mixed-subject mock exam simulating real CEE conditions.",
      category: "Mock Exams",
      examType: "MBBS/CEE",
      difficulty: "hard",
      durationMinutes: 20,
      isPremium: true,
      questions: [
        {
          questionText: "Which vitamin deficiency causes scurvy?",
          options: ["Vitamin A", "Vitamin B12", "Vitamin C", "Vitamin D"],
          correctIndex: 2,
          explanation: "Ascorbic acid (vitamin C) deficiency causes scurvy.",
          marks: 2,
        },
        {
          questionText: "The pH of a neutral solution at 25°C is:",
          options: ["0", "7", "10", "14"],
          correctIndex: 1,
          explanation: "Neutral solutions have pH 7 at standard temperature.",
          marks: 2,
        },
        {
          questionText: "Acceleration due to gravity on the Moon is about what fraction of Earth's?",
          options: ["1/2", "1/4", "1/6", "1/8"],
          correctIndex: 2,
          explanation: "Lunar gravity is ≈ 1.62 m/s², roughly one sixth of Earth's.",
          marks: 2,
        },
        {
          questionText: "DNA replication occurs during which phase?",
          options: ["G1 phase", "S phase", "G2 phase", "M phase"],
          correctIndex: 1,
          explanation: "DNA synthesis happens in the S (synthesis) phase of interphase.",
          marks: 2,
        },
        {
          questionText: "Which gas is primarily responsible for the greenhouse effect on Earth after water vapor?",
          options: ["Oxygen", "Nitrogen", "Carbon dioxide", "Helium"],
          correctIndex: 2,
          explanation: "CO₂ is the most significant long-lived greenhouse gas after water vapor.",
          marks: 2,
        },
      ],
    },
    {
      title: "Nursing Fundamentals Check",
      description: "Basic nursing concepts and patient care principles.",
      category: "Nursing",
      examType: "Nursing",
      difficulty: "easy",
      durationMinutes: 10,
      isPremium: false,
      questions: [
        {
          questionText: "Normal resting adult heart rate ranges between:",
          options: ["40–60 bpm", "60–100 bpm", "100–140 bpm", "140–180 bpm"],
          correctIndex: 1,
          explanation: "Normal adult resting heart rate is 60–100 beats per minute.",
          marks: 1,
        },
        {
          questionText: "The first step of the nursing process is:",
          options: ["Diagnosis", "Planning", "Assessment", "Evaluation"],
          correctIndex: 2,
          explanation: "Assessment always comes first in the nursing process.",
          marks: 1,
        },
        {
          questionText: "Standard hand hygiene should last at least:",
          options: ["5 seconds", "20 seconds", "45 seconds", "2 minutes"],
          correctIndex: 1,
          explanation: "WHO recommends at least 20 seconds of thorough handwashing.",
          marks: 1,
        },
      ],
    },
  ];

  for (const quiz of quizzes) {
    const exists = await QuizModel.findOne({ title: quiz.title });
    if (!exists) {
      await QuizModel.create(quiz);
      console.log(`Created quiz: ${quiz.title}`);
    }
  }

  console.log("Seed complete.");
  await mongoose.disconnect();
};

seed().catch((error) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
