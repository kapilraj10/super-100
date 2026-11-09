export interface User {
  _id: string;
  name: string;
  email: string;
  avatar: { public_id: string; url: string };
  role: "user" | "admin";
  isVerified: boolean;
  courses: { courseId: string }[];
  examType?: string;
  targetYear?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Course {
  _id: string;
  name: string;
  description: string;
  categories: string;
  price: number;
  estimatedPrice?: number;
  thumbnail: { public_id: string; url: string };
  tags: string;
  level: string;
  demoUrl: string;
  benefits: { title: string }[];
  prerequisites: { title: string }[];
  reviews: Review[];
  courseData: CourseData[];
  ratings: number;
  purchased: number;
  createdAt: string;
  updatedAt: string;
}

export interface CourseData {
  videoUrl: string;
  videoThumbnail: { public_id: string; url: string };
  title: string;
  videoSection: string;
  description: string;
  videoLength: number;
  videoPlayer: string;
  links: { title: string; url: string }[];
  suggestion: string;
  questions: CourseQuestion[];
}

export interface CourseQuestion {
  user: User;
  question: string;
  questionReplies: { user: User; answer: string }[];
}

export interface Review {
  user: User;
  rating: number;
  comment: string;
  commentReplies: { user: User; comment: string }[];
}

export interface Quiz {
  _id: string;
  title: string;
  description: string;
  category: string;
  unit?: string;
  type?: "Quiz" | "Exam" | "Mock" | "Weekly" | "Course";
  mockDate?: string;
  mockStatus?: "upcoming" | "open" | "ended" | null;
  examType: string;
  difficulty: "easy" | "medium" | "hard";
  durationMinutes: number;
  questions: QuizQuestion[];
  isPremium: boolean;
  negativeMarking: boolean;
  isActive: boolean;
  totalMarks: number;
  questionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface QuizQuestion {
  questionText: string;
  options: string[];
  correctIndex?: number;
  explanation?: string;
  marks: number;
  timePerQuestion: number;
}

export interface Attempt {
  _id: string;
  userId: string;
  quizId: string;
  quiz?: Quiz;
  status: "in-progress" | "completed";
  answers: AttemptAnswer[];
  score: number;
  totalMarks: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  timeTaken: number;
  startedAt: string;
  submittedAt?: string;
  completedAt?: string;
  review?: ReviewQuestion[];
  createdAt: string;
}

export interface AttemptAnswer {
  questionIndex: number;
  selectedIndex: number | null;
}

export interface ReviewQuestion {
  questionIndex: number;
  questionText: string;
  options: string[];
  correctIndex: number;
  selectedIndex: number | null;
  isCorrect: boolean;
  explanation?: string;
  marks: number;
}

export interface Plan {
  _id: string;
  name: string;
  description: string;
  price: number;
  durationDays: number;
  features: string[];
  isActive: boolean;
  sortOrder: number;
}

export interface Subscription {
  hasActive: boolean;
  planName: string;
  planId?: string;
  status: "active" | "expired" | "cancelled";
  startDate?: string;
  endDate?: string;
}

export interface Notification {
  _id: string;
  title: string;
  message: string;
  status: "unread" | "read";
  userId?: string;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  avatar?: { public_id: string; url: string };
  points: number;
  quizzesAttempted: number;
  accuracy: number;
}

export interface DashboardData {
  stats: {
    totalAttempts: number;
    quizzesAttempted: number;
    availableQuizzes: number;
    totalCorrect: number;
    totalWrong: number;
    totalSkipped: number;
    accuracy: number;
    averagePercentage: number;
    bestPercentage: number;
    points: number;
    rank: number;
    totalRankedUsers: number;
  };
  subscription: Subscription;
  recentAttempts: Attempt[];
  recommendedQuizzes: Quiz[];
}

export interface AnalyticsData {
  totals: {
    quizSeconds: number;
    videoSeconds: number;
    totalSeconds: number;
    quizHours: number;
    videoHours: number;
    totalHours: number;
  };
  counts: {
    quizzesTaken: number;
    lecturesCompleted: number;
    coursesStarted: number;
  };
  quiz: {
    averagePercentage: number;
    bestPercentage: number;
  };
  streakDays: number;
  daily: {
    date: string;
    quizSeconds: number;
    videoSeconds: number;
  }[];
}

export interface PaymentMethod {
  _id: string;
  name: string;
  accountName?: string;
  accountNumber?: string;
  instructions?: string;
  qrImage?: { public_id?: string; url?: string };
  isActive: boolean;
}

export interface Payment {
  _id: string;
  userId: string;
  type: "COURSE" | "PLAN";
  courseId?: string;
  planId?: string;
  methodId: string;
  amount: number;
  transactionCode: string;
  proof?: { public_id?: string; url?: string };
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejectionReason?: string;
  verifiedAt?: string;
  createdAt: string;
  courseName?: string;
  methodName?: string;
  userName?: string;
  userEmail?: string;
}

export interface LiveClass {
  _id: string;
  title: string;
  description?: string;
  courseId?: string;
  scheduledAt: string;
  durationMinutes: number;
  status: "scheduled" | "live" | "completed" | "cancelled";
  hasMeeting: boolean;
  joinOpensAt: string;
  joinClosesAt: string;
  zoomMeetingId?: string;
}

export interface Layout {
  _id: string;
  type: "Banner" | "FAQ" | "Categories" | "QuizCategories";
  faq?: { question: string; answer: string }[];
  categories?: { title: string; units?: string[] }[];
  banner?: { image: { public_id: string; url: string }; title: string; subTitle: string };
}
