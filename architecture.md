# System Architecture — IntelliLearn

## System Overview

IntelliLearn is a serverless, AI-augmented e-learning platform built entirely on AWS. The frontend is a React SPA hosted on EC2 with Nginx, communicating with a Lambda-backed API via API Gateway. AI features are powered by OpenAI (Whisper + GPT), and content is delivered globally through CloudFront.

## Architecture Diagram

```mermaid
graph TB
    subgraph "Frontend (EC2 + Nginx)"
        FE[React SPA<br/>React Router + Cognito Auth]
        NX[Nginx Reverse Proxy]
    end

    subgraph "API Layer"
        APIGW[API Gateway<br/>HTTP API + CORS]
    end

    subgraph "Compute (Serverless)"
        API[api-final Lambda<br/>Node.js 18 | 300s timeout | 1024MB]
        TP[transcribeProcessor Lambda<br/>Node.js 18 | 300s timeout | 2048MB]
    end

    subgraph "Storage"
        S3[Amazon S3<br/>intellilearn-assets-arjun-dev]
        CF[CloudFront CDN<br/>d2fdhbzz63tlp5.cloudfront.net]
    end

    subgraph "Database"
        DDB[(DynamoDB<br/>3 Tables + GSI)]
    end

    subgraph "Auth"
        COG[Amazon Cognito<br/>User Pool + Groups]
    end

    subgraph "Notifications"
        SNS[Amazon SNS<br/>intellilearn-notify-dev]
    end

    subgraph "AI Services (External)"
        WHISPER[OpenAI Whisper<br/>Speech-to-Text]
        GPT[OpenAI GPT-4o-mini<br/>Notes + Quiz Generation]
    end

    FE --> NX
    NX -->|/api/*| APIGW
    APIGW --> API
    S3 -->|ObjectCreated trigger| TP
    API --> DDB
    API --> S3
    API --> SNS
    API --> GPT
    TP --> S3
    TP --> WHISPER
    TP --> GPT
    TP --> DDB
    S3 --> CF
    CF --> FE
    COG --> FE
    COG --> API
```

## Layer Breakdown

### Frontend Layer (EC2 + Nginx)
- **Technology**: React.js, React Router, Axios
- **Hosting**: Ubuntu EC2 instance with Nginx reverse proxy
- **Auth**: JWT tokens from Cognito, decoded client-side for role-based UI
- **Routing**: `/api/*` proxied to API Gateway, eliminating CORS issues
- **Content delivery**: Videos/PDFs served via CloudFront domain

### API Layer (API Gateway + Lambda)
- **API Gateway**: HTTP API with CORS, proxy route `/{proxy+}` → single Lambda
- **api-final Lambda**: Handles ALL API endpoints (monolithic handler with path matching)
  - Course CRUD, enrollment, progress, notifications
  - AI notes/quiz generation, PDF export
  - Admin analytics, user confirmation
  - Pre-signed URL generation for uploads
- **Timeout**: 300s (to handle long AI generation calls)
- **Memory**: 1024MB

### AI Processing Layer (Lambda + OpenAI)
- **transcribeProcessor Lambda**: Event-driven, triggered by S3 uploads
  - Downloads video from S3
  - Sends to Whisper API for transcription
  - Sends transcript to GPT-4o-mini for notes + quiz
  - Stores results in DynamoDB
- **Timeout**: 300s
- **Memory**: 2048MB (handles large video file buffers)
- **Fallback**: Local template-based notes if OpenAI fails

### Data Layer (DynamoDB)

| Table | Partition Key | Sort Key | Purpose |
|---|---|---|---|
| IntelliLearn-Courses-dev | courseId (S) | — | Course metadata |
| IntelliLearn-Content-dev | contentId (S) | — | Notes, quizzes, videos, materials, notifications |
| IntelliLearn-Progress-dev | userId (S) | courseId (S) | Student enrollment & progress |

**GSI**: `courseTypeIdx` on Content table (courseId + type) for efficient content queries

### Storage Layer (S3 + CloudFront)

```
s3://intellilearn-assets-arjun-dev/
├── uploads/          ← Raw instructor video uploads (triggers Lambda)
├── notes/            ← AI-generated PDF notes
├── quizzes/          ← Exported quiz files
├── covers/           ← Course cover images
└── materials/        ← Instructor PDF materials
```

- **S3**: Central blob storage, CORS-enabled, pre-signed URLs for secure uploads
- **CloudFront**: Global CDN, serves all S3 content with low latency

### Auth Layer (Amazon Cognito)
- User Pool with email-based sign up/login
- JWT tokens validated in Lambda (decoded from Authorization header)
- Three groups: `admin`, `instructor`, `student`
- Role extracted from `cognito:groups` claim in JWT payload

### Notification Layer (Amazon SNS)
- Topic: `intellilearn-notify-dev`
- Notifications stored in DynamoDB for in-app display
- Role-filtered at query time (not at publish time)

## Data Flow — Video Upload to AI Content

```mermaid
sequenceDiagram
    participant I as Instructor
    participant FE as Frontend
    participant API as API Lambda
    participant S3 as S3 Bucket
    participant TP as transcribeProcessor
    participant W as Whisper API
    participant G as GPT-4o-mini
    participant DB as DynamoDB

    I->>FE: Upload video for topic
    FE->>API: POST /get-presigned-url
    API-->>FE: Pre-signed S3 URL
    FE->>S3: PUT video (direct upload)
    S3->>TP: ObjectCreated event trigger
    TP->>S3: GetObject (download video)
    TP->>W: Send audio buffer
    W-->>TP: Transcript text
    TP->>G: "Generate study notes from transcript"
    G-->>TP: Structured notes
    TP->>G: "Generate 5 MCQ quizzes in JSON"
    G-->>TP: Quiz JSON
    TP->>DB: Store notes (Content table)
    TP->>DB: Store quiz (Content table)
```

## Data Flow — Student Learning

```mermaid
sequenceDiagram
    participant S as Student
    participant FE as Frontend
    participant API as API Lambda
    participant DB as DynamoDB
    participant CF as CloudFront

    S->>FE: Browse courses
    FE->>API: GET /courses
    API->>DB: Scan Courses table
    API-->>FE: Course list (no video URLs)
    S->>FE: Enroll in course
    FE->>API: POST /enroll {courseId}
    API->>DB: Put progress entry (0%)
    S->>FE: View course content
    FE->>API: GET /courses/{id}
    API->>DB: Check enrollment
    API-->>FE: Course details + CloudFront video URLs
    FE->>CF: Stream video
    S->>FE: Request AI notes
    FE->>API: POST /courses/{id}/topics/{idx}/ai-notes
    API->>DB: Store & return notes
```

## API Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/get-presigned-url` | Any | Get S3 upload URL |
| GET | `/courses` | Any | List courses (filtered by role) |
| POST | `/courses` | Instructor | Create course |
| GET | `/courses/{id}` | Any | Get course detail (content gated by enrollment) |
| DELETE | `/courses/{id}` | Instructor | Soft-delete course |
| POST | `/enroll` | Student | Enroll in course |
| POST | `/progress` | Student | Update progress |
| GET | `/progress/student` | Student | Get own progress |
| GET | `/progress/instructor` | Instructor | Get students' progress |
| GET | `/notifications` | Any | Get role-filtered notifications |
| POST | `/courses/{id}/topics/{idx}/ai-notes` | Any | Generate AI notes |
| GET | `/courses/{id}/topics/{idx}/quiz` | Any | Get/generate topic quiz |
| GET | `/courses/{id}/topics/{idx}/notes/pdf` | Any | Download notes as PDF |
| POST | `/courses/{id}/ai-summary` | Any | Generate course summary |
| POST | `/courses/{id}/study-plan` | Any | Generate study plan |
| POST | `/courses/{id}/topics/{idx}/videos` | Instructor | Add topic video |
| POST | `/courses/{id}/materials` | Instructor | Add PDF material |
| POST | `/videos/{id}/transcribe` | Any | Transcribe video |
| GET | `/videos/{id}/quiz` | Any | Get video quiz |
| GET | `/videos/{id}/notes/pdf` | Any | Download video notes PDF |
| GET | `/admin/analytics` | Admin | Platform analytics |
| POST | `/admin/confirm-user` | Admin | Confirm user signup |

## Security Model

- **Authentication**: Cognito JWT on every request (validated in Lambda)
- **Authorization**: Role-based filtering in application logic
- **Data isolation**: Instructors see only own courses; students see only enrolled content
- **Upload security**: Pre-signed URLs (1hr expiry), no direct S3 access
- **CORS**: Configured at API Gateway + Lambda response headers + Nginx proxy
- **Content protection**: Video/material URLs only returned to enrolled students

## Deployment

| Component | Platform | Details |
|---|---|---|
| Frontend | EC2 (ap-south-1) | Ubuntu + Nginx, static React build |
| Backend | AWS Lambda | Serverless Framework deployment |
| API | API Gateway | HTTP API, auto-managed by Serverless |
| Database | DynamoDB | On-demand (PAY_PER_REQUEST) |
| Storage | S3 | Single bucket, prefix-organized |
| CDN | CloudFront | Connected to S3, global edge caching |
| Auth | Cognito | User Pool in ap-south-1 |
| IaC | Serverless Framework v4 | `serverless.yml` defines all resources |
