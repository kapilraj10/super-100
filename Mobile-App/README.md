<div align="center">

# Becodemy

### Learning Management System (LMS) Mobile Application

[![React Native](https://img.shields.io/badge/React_Native-0.74.5-61DAFB?logo=react&logoColor=white)](https://reactnative.dev/)
[![Expo](https://img.shields.io/badge/Expo_SDK-51-000020?logo=expo&logoColor=white)](https://expo.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3.3-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/License-Private-red)](#)

A full-featured mobile LMS that lets users browse, purchase, and consume online courses with video lessons, Q&A, reviews, support tickets, push notifications, and in-app purchases.

</div>

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
  - [Installation](#installation)
  - [Environment Variables](#environment-variables)
  - [Running the App](#running-the-app)
- [Build & Deployment](#build--deployment)
  - [EAS Build Profiles](#eas-build-profiles)
  - [Building for Android](#building-for-android)
  - [Building for iOS](#building-for-ios)
- [Architecture](#architecture)
  - [Navigation](#navigation)
  - [State Management](#state-management)
  - [API Layer](#api-layer)
  - [Theme System](#theme-system)
- [API Reference](#api-reference)
- [In-App Purchases](#in-app-purchases)
- [Push Notifications](#push-notifications)
- [Scripts](#scripts)
- [Configuration](#configuration)
- [Platform Requirements](#platform-requirements)
- [Contributing](#contributing)

---

## Features

| Category | Features |
|---|---|
| **Authentication** | Google Sign-In, GitHub OAuth, JWT-based session management, SecureStore token persistence |
| **Course Browsing** | Course catalog with thumbnails, ratings, pricing, lecture counts, and student counts |
| **Course Details** | Prerequisites, benefits, about/lessons/reviews tabs, expandable lesson sections |
| **Video Player** | Embedded YouTube video playback via WebView, video completion tracking, circular progress indicator |
| **In-App Purchases** | Free courses (API order), paid courses via `react-native-iap` (iOS + Android native billing) |
| **Q&A System** | Per-lesson questions with threaded replies |
| **Reviews & Ratings** | Star ratings with review submission per course |
| **Support System** | Ticket creation, real-time ticket chat, ticket status tracking (Pending/Answered/Closed) |
| **Push Notifications** | Expo push notifications, deep linking to course content, notification preferences |
| **Notifications** | In-app notification feed with filter tabs (All, Courses, Resources, Support Center) and swipe-to-delete |
| **Dark/Light Theme** | Animated theme toggle, persisted preference via AsyncStorage |
| **Onboarding** | 3-step animated onboarding with gesture-based slides and SVG wave animations |
| **Profile** | User info, enrolled courses count, certificates, settings, FAQ, privacy policy |
| **Resources** | Video lesson resource library with external links |

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Framework** | React Native 0.74.5 |
| **Platform** | Expo SDK 51 (Managed workflow with `expo-dev-client`) |
| **Language** | TypeScript 5.3.3 (strict mode) |
| **Routing** | Expo Router 3.5.24 (file-based) |
| **State Management** | React Context API + Custom Hooks |
| **HTTP Client** | Axios |
| **Authentication** | Google Sign-In, GitHub OAuth, JWT (`expo-jwt`), SecureStore |
| **In-App Purchases** | `react-native-iap` 12.16.2 |
| **Push Notifications** | `expo-notifications` |
| **Animations** | Moti, react-native-reanimated |
| **UI Components** | @gorhom/bottom-sheet, expo-blur, expo-linear-gradient, react-native-svg, react-native-swiper |
| **Video Playback** | react-native-webview (YouTube embed) |
| **Responsive Scaling** | react-native-size-matters + custom windowWidth/windowHeight utils |
| **Font** | Poppins (300-700) via @expo-google-fonts |
| **Build Tool** | EAS Build + EAS Submit |

---

## Project Structure

```
Mobile-App/
├── app/                          # Expo Router - File-based routing
│   ├── _layout.tsx               # Root layout (ThemeProvider, NotificationProvider, IAP)
│   ├── index.tsx                 # Auth gate (redirects to onboarding or tabs)
│   ├── (tabs)/                   # Bottom tab navigation
│   │   ├── _layout.tsx           # Tab bar config (Home, Courses, Resources, Profile)
│   │   ├── index.tsx             # Home tab
│   │   ├── courses/index.tsx     # Courses tab
│   │   ├── resources/index.tsx   # Resources tab
│   │   └── profile/index.tsx     # Profile tab
│   └── (routes)/                 # Stack navigation (detail/modal screens)
│       ├── course-access/        # Video player, Q&A, reviews
│       ├── course-details/       # Course info and purchase
│       ├── enrolled-courses/     # Enrolled courses list
│       ├── faq/                  # FAQ accordion
│       ├── my-tickets/           # Support tickets list
│       ├── notification/         # Notification feed
│       ├── onboarding/           # Intro slides
│       ├── settings/             # App settings
│       ├── support-center/       # Support hub
│       └── support-chat/         # Ticket chat
│
├── screens/                      # Screen components (business logic + UI)
│   ├── courses/                  # CoursesScreen, CourseDetailsScreen, CourseAccessScreen
│   ├── faq/                      # FAQScreen
│   ├── home/                     # HomeScreen
│   ├── my-tickets/               # MyTicketsScreen
│   ├── notification/             # NotificationScreen
│   ├── onboarding/               # OnboardingScreen
│   ├── profile/                  # ProfileScreen
│   ├── resources/                # ResourcesScreen
│   ├── settings/                 # SettingsScreen
│   ├── support-center/           # SupportCenterScreen
│   └── support-chat/             # SupportChatScreen
│
├── components/                   # Reusable UI components
│   ├── auth/                     # AuthModal (Google/GitHub/Apple sign-in)
│   ├── cards/                    # CourseCard, QuestionCard, ReviewCard, SourceCodeCard
│   ├── common/                   # GradientText, ThemeSwitcher
│   ├── course/                   # BottomCourseAccess, CourseDetailsTabs, CourseLesson
│   ├── home/                     # HomeBanner, WelcomeHeader
│   └── onboarding/               # Slide, Slider, Wave
│
├── context/                      # React Context providers
│   ├── theme.context.tsx         # Dark/light theme state + persistence
│   └── notification.provider.tsx # Push notification context + listeners
│
├── hooks/                        # Custom hooks
│   ├── fetch/                    # useUser, useGetCourses (API fetching)
│   ├── useUserData.tsx           # Read user data from SecureStore
│   ├── useColorScheme.ts         # Platform color scheme
│   └── useThemeColor.ts          # Theme color utility
│
├── configs/                      # Static configuration
│   ├── constants.tsx             # Onboarding slides, banners, FAQ, notifications data
│   └── global.d.ts              # TypeScript type definitions
│
├── constants/
│   └── Colors.ts                 # Light/dark color palette
│
├── themes/
│   └── app.constant.tsx          # Screen dimensions, fonts, responsive helpers
│
├── utils/                        # Utility components
│   ├── skelton.tsx               # Skeleton loader + Spacer
│   ├── course-details-skelton.tsx
│   ├── ratings.tsx               # Star rating display
│   └── registerForPushNotificationsAsync.tsx
│
├── assets/
│   ├── audio/                    # notification.wav
│   ├── fonts/                    # SpaceMono-Regular.ttf
│   ├── images/                   # App icons, onboarding, tab icons, etc.
│   └── svgs/                     # SVG components for onboarding, support center
│
├── android/                      # Android native project (compileSdk 34)
├── ios/                          # iOS native project (iOS 13.4+)
├── scripts/                      # Project reset utility
├── .env.example                  # Environment variables template
├── app.json                      # Expo configuration
├── eas.json                      # EAS Build configuration
├── babel.config.js               # Babel configuration
├── metro.config.js               # Metro bundler configuration
└── tsconfig.json                 # TypeScript configuration (strict)
```

---

## Prerequisites

| Requirement | Version |
|---|---|
| **Node.js** | >= 18.x |
| **npm** | >= 9.x |
| **Expo CLI** | >= 12.6.2 (`npm install -g eas-cli`) |
| **Android Studio** | For Android emulator / builds |
| **Xcode** | >= 14.0 (macOS only, for iOS simulator / builds) |
| **CocoaPods** | >= 1.12 (macOS only, for iOS dependencies) |

---

## Getting Started

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd Mobile-App

# Install dependencies
npm install

# Install iOS dependencies (macOS only)
cd ios && pod install && cd ..
```

### Environment Variables

Copy the example environment file and fill in the values:

```bash
cp .env.example .env
```

| Variable | Description | Required |
|---|---|---|
| `EXPO_PUBLIC_SERVER_URI` | Backend API base URL | Yes |
| `EXPO_PUBLIC_JWT_SECRET_KEY` | Secret key for JWT token signing | Yes |
| `EXPO_PUBLIC_IOS_GOOGLE_API_KEY` | iOS Google Sign-In client ID | Yes |
| `EXPO_PUBLIC_GITHUB_CLIENT_ID` | GitHub OAuth application client ID | Yes |
| `EXPO_PUBLIC_GITHUB_CLIENT_SECRET` | GitHub OAuth application client secret | Yes |

> **Note:** All variables must use the `EXPO_PUBLIC_` prefix for client-side access in Expo.

### Running the App

```bash
# Start the development server (requires dev client build)
npm start

# Run on Android
npm run android

# Run on iOS (macOS only)
npm run ios

# Run on Web
npm run web
```

> **Important:** This project uses `expo-dev-client`, so you cannot use Expo Go. You must build a development client first or use `npm run android` / `npm run ios` with a connected device/emulator.

---

## Build & Deployment

This project uses **EAS Build** for building and **EAS Submit** for app store submission.

### EAS Build Profiles

| Profile | Purpose | Distribution |
|---|---|---|
| `development` | Development client for local testing | Internal |
| `preview` | Preview builds for testing/QA | Internal |
| `production` | Production builds for app stores | Store |

### Building for Android

```bash
# Development build
eas build --platform android --profile development

# Preview build
eas build --platform android --profile preview

# Production build
eas build --platform android --profile production
```

### Building for iOS

```bash
# Development build
eas build --platform ios --profile development

# Preview build
eas build --platform ios --profile preview

# Production build
eas build --platform ios --profile production
```

### Submitting to Stores

```bash
# Submit to Google Play Store
eas submit --platform android --profile production

# Submit to Apple App Store
eas submit --platform ios --profile production
```

> **Note:** Production builds use `autoIncrement: true` in `eas.json` to automatically bump the version number. Environment variables for production must be filled in `eas.json` before building.

---

## Architecture

### Navigation

The app uses **Expo Router** (file-based routing) with two navigation groups:

- **`(tabs)/`** - Bottom tab navigation with 4 tabs: Home, Courses, Resources, Profile
- **`(routes)/`** - Stack navigation for detail and modal screens

```
Root Stack
├── index (Auth Gate - checks SecureStore for token)
├── (tabs)/
│   ├── index          → HomeScreen
│   ├── courses/       → CoursesScreen
│   ├── resources/     → ResourcesScreen
│   └── profile/       → ProfileScreen
└── (routes)/
    ├── onboarding     → OnboardingScreen
    ├── course-details → CourseDetailsScreen
    ├── course-access  → CourseAccessScreen
    ├── enrolled-courses → EnrolledCoursesScreen
    ├── settings       → SettingsScreen
    ├── notification   → NotificationScreen
    ├── support-center → SupportCenterScreen
    ├── support-chat   → SupportChatScreen
    ├── my-tickets     → MyTicketsScreen
    └── faq            → FAQScreen
```

### State Management

| Mechanism | Location | Purpose |
|---|---|---|
| `ThemeContext` | `context/theme.context.tsx` | Dark/light theme state, persisted in AsyncStorage |
| `NotificationContext` | `context/notification.provider.tsx` | Push token, notification listeners, deep linking |
| `useUser()` | `hooks/fetch/useUser.tsx` | Current user data from API (`/me` endpoint) |
| `useGetCourses()` | `hooks/fetch/useGetCourses.tsx` | Course list from API (`/get-courses` endpoint) |
| `useUserData()` | `hooks/useUserData.tsx` | Cached user data from SecureStore |
| Local `useState` | Per-screen | UI state (modals, tabs, forms, loading) |

### API Layer

- **HTTP Client:** Axios with interceptors for JWT auth headers
- **Base URL:** Configured via `EXPO_PUBLIC_SERVER_URI`
- **Authentication:** JWT tokens signed client-side, stored in `expo-secure-store`
- **Token Flow:** SecureStore `accessToken` -> Axios `Authorization` header -> Backend `/login` endpoint

### Theme System

- Custom React Context providing `{ theme, toggleTheme }`
- Persisted user preference via AsyncStorage (`userTheme` key)
- Defaults to system color scheme on first launch
- Color palette changes between dark and light modes (primary, accent, backgrounds, cards)

---

## API Reference

All endpoints are prefixed with the `EXPO_PUBLIC_SERVER_URI` base URL.

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/login` | Authenticate with JWT-signed token |
| `GET` | `/me` | Get current user profile |

### Courses

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/get-courses` | Fetch all available courses |
| `GET` | `/get-reviews/:courseId` | Fetch reviews for a course |
| `POST` | `/add-review` | Submit a course review |

### Orders & Purchases

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/create-free-order` | Order a free course |
| `POST` | `/create-order` | Create an iOS in-app purchase order |
| `POST` | `/android-create-order` | Create an Android in-app purchase order |

### Q&A

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/get-questions/:contentId` | Fetch questions for a lesson |
| `PUT` | `/adding-reply` | Add a reply to a question |

### Notifications

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/get-notifications` | Fetch all notifications |
| `DELETE` | `/delete-notification/:id` | Delete a notification |
| `PUT` | `/update-push-token` | Update device push token |

### Video Progress

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/video-complete-history` | Get video completion status |
| `POST` | `/add-video-complete-history` | Mark a video as completed |

### Support Tickets

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/create-ticket` | Create a new support ticket |
| `GET` | `/get-ticket/:ticketId` | Fetch ticket with replies |
| `PUT` | `/ticket-reply` | Reply to a support ticket |

---

## In-App Purchases

The app uses `react-native-iap` for native in-app purchases:

- **Free courses:** Ordered via direct API call (`/create-free-order`)
- **Paid courses:** Processed through platform-native billing (Apple IAP / Google Play Billing) via `react-native-iap`
- **iOS flow:** `/create-order` endpoint -> native IAP purchase -> receipt validation
- **Android flow:** `/android-create-order` endpoint -> native IAP purchase -> receipt validation
- Product SKU: `"test"` (configurable)

> **Note:** Product SKUs must be configured in App Store Connect (iOS) and Google Play Console (Android) before testing purchases.

---

## Push Notifications

- Registered via `expo-notifications` with `registerForPushNotificationsAsync()`
- Android notification channel: `default` with MAX importance
- Push token sent to backend via `/update-push-token`
- Notification tap triggers deep linking to course content
- User preferences configurable in Settings (Course Updates, Support Ticket Response, Latest Updates)

---

## Scripts

| Script | Command | Description |
|---|---|---|
| `start` | `expo start --dev-client` | Start dev server with development client |
| `android` | `expo run:android` | Build and run on Android |
| `ios` | `expo run:ios` | Build and run on iOS |
| `web` | `expo start --web` | Start for web browser |
| `test` | `jest --watchAll` | Run tests in watch mode |
| `lint` | `expo lint` | Lint project with Expo's linter |
| `reset-project` | `node ./scripts/reset-project.js` | Reset project to blank state |

---

## Configuration

### TypeScript

- **Strict mode** enabled
- Path alias: `@/*` maps to `./*` (e.g., `import X from '@/components/X'`)
- Typed routes enabled via `experiments.typedRoutes` in `app.json`

### Expo Plugins

| Plugin | Purpose |
|---|---|
| `expo-router` | File-based routing |
| `expo-secure-store` | Encrypted key-value storage |
| `react-native-iap` | In-app purchases |
| `@react-native-google-signin/google-signin` | Google OAuth |

### Android

- **compileSdk:** 34
- **minSdk:** 23
- **targetSdk:** 34
- **Kotlin:** 1.9.23
- **Hermes:** Enabled
- **NDK:** 26.1.10909125

### iOS

- **Minimum iOS:** 13.4
- **Hermes:** Enabled
- **Bundle Identifier:** `com.becodemy.youtubetutorial`

---

## Platform Requirements

| Platform | Minimum OS | Device |
|---|---|---|
| **Android** | API 23 (Android 6.0) | Physical device or emulator |
| **iOS** | 13.4 | Physical device or simulator |
| **Web** | Modern browsers | Chrome, Firefox, Safari, Edge |

---

## Contributing

1. Create a feature branch from `main`
2. Follow the existing code conventions (inline styles, file-based routing, Context API for state)
3. Ensure TypeScript strict mode compliance (`npm run lint`)
4. Test on both Android and iOS before submitting
5. Submit a pull request with a clear description of changes

---

## License

This is a private, proprietary project. Unauthorized distribution or reproduction is prohibited.

---

## Support

- **Email:** support@becodemy.com
- **Privacy Policy:** [becodemy.com/privacy-policy](https://www.becodemy.com/privacy-policy)
