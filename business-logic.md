# Business Logic — IntelliLearn

## Business Overview

IntelliLearn is an AI-powered e-learning platform that transforms traditional lecture videos into interactive learning resources. Built for the Department of IST, CEG, Anna University, it automates transcription, note generation, and quiz creation using OpenAI Whisper + GPT, while leveraging AWS serverless infrastructure for scalability and cost efficiency.

## Core Business Transactions

### 1. Course Lifecycle Management

**Instructor creates a course:**
1. Instructor provides title, description, cover image, and topic list
2. System stores metadata in DynamoDB (Courses table)
3. A "New Course Available" notification is generated for all students
4. Course is immediately visible to students for enrollment

**Adding content to a course:**
- Instructors upload topic-specific videos (stored in S3 via pre-signed URLs)
- Instructors upload PDF materials (stored in S3)
- Enrolled students are notified on each new upload

**Deleting a course:**
- Soft delete (marks `deleted: true` in DynamoDB)
- Deleted courses are filtered out from listings and student progress

### 2. AI-Powered Content Generation Pipeline

```
Video Upload (S3) → Lambda Trigger → Whisper API (Transcription) → GPT (Notes + Quiz) → DynamoDB Storage
```

**Automated pipeline (transcribeProcessor):**
1. Instructor uploads video to `uploads/` prefix in S3
2. S3 ObjectCreated event triggers the transcribeProcessor Lambda
3. Lambda downloads file, sends to OpenAI Whisper → gets transcript
4. Transcript sent to GPT-4o-mini → generates structured study notes
5. Transcript sent to GPT-4o-mini → generates 5 MCQ quizzes (JSON format)
6. Notes and quizzes stored in DynamoDB Content table

**On-demand AI generation (api-final):**
- Students can request AI topic notes (GPT-3.5-turbo with fallback to local templates)
- System generates quizzes from existing notes
- Course summaries and study plans generated on demand
- PDF export of AI-generated notes

### 3. Student Registration & Enrollment

- Students sign up via Amazon Cognito (email + password)
- Students browse all available courses (regardless of enrollment)
- Enrollment creates a progress entry (`0%`, timestamped)
- Once enrolled, students can access:
  - Video streams (via CloudFront URLs)
  - PDF materials (download links)
  - AI-generated notes and quizzes
- Unenrolled students can preview course info but NOT access content

### 4. Progress Tracking

- Progress percentage tracked per student per course
- `lastAccessed` timestamp updated on each interaction
- Students see only their own progress (filtered by userId)
- Instructors see progress for students enrolled in their courses only
- Deleted courses are excluded from progress views

### 5. Notifications

Notifications are stored in DynamoDB (Content table, type: "notification") and filtered by role:

| Trigger | Who Sees It |
|---|---|
| New course created | All students |
| Student enrolls | Instructor of that course |
| New video uploaded | Students enrolled in that course |
| New material uploaded | Students enrolled in that course |

- **Admins** see all notifications
- **Instructors** see only notifications related to their courses
- **Students** see course creation + content updates for enrolled courses

### 6. Admin Operations

- View platform analytics (total users, students, instructors, admins)
- User list grouped by role
- Manual user confirmation (workaround for Cognito email verification issues)
- Full visibility into all courses and content

## Business Rules

- Only authenticated users can access APIs (JWT validation on every request)
- Instructors only see/manage courses they created (`createdBy` field)
- Students can only access content for courses they're enrolled in
- Video/material URLs are only returned if user is enrolled
- Pre-signed upload URLs expire after 1 hour
- AI notes generation falls back to detailed local templates if OpenAI API fails
- Quizzes are generated from notes — notes must exist first
- Course deletion is soft (data preserved, hidden from views)
- Notifications are role-filtered at query time

## User Roles (Cognito Groups)

| Role | Capabilities |
|---|---|
| **Admin** | Full analytics, user management, confirm users, see all data |
| **Instructor** | Create courses, upload videos/materials, view enrolled students' progress |
| **Student** | Browse courses, enroll, access content, view AI notes/quizzes, track progress |

## Content Types in DynamoDB

| Type | Description |
|---|---|
| `topic-video` | Video uploaded to a course topic |
| `material` | PDF material for a course |
| `notes` | Auto-generated notes (from transcribeProcessor) |
| `quiz` | Auto-generated quiz (from transcribeProcessor) |
| `topic-ai-notes` | On-demand AI notes for a topic |
| `topic-ai-quiz` | Quiz derived from AI topic notes |
| `topic-video-notes` | Notes generated from a specific video |
| `topic-video-quiz` | Quiz generated from video notes |
| `course-ai-summary` | AI-generated course overview |
| `ai-study-plan` | Personalized study plan |
| `notification` | System notification |
| `user-confirmation` | Admin user confirmation record |
