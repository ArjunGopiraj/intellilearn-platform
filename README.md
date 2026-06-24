# IntelliLearn — AI-Powered E-Learning Platform on AWS

![AWS](https://img.shields.io/badge/AWS-Serverless-FF9900?logo=amazonaws&logoColor=white)
![Lambda](https://img.shields.io/badge/Lambda-Node.js%2018-339933?logo=awslambda&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![DynamoDB](https://img.shields.io/badge/DynamoDB-NoSQL-4053D6?logo=amazondynamodb&logoColor=white)
![OpenAI](https://img.shields.io/badge/OpenAI-Whisper%20+%20GPT-412991?logo=openai&logoColor=white)
![S3](https://img.shields.io/badge/S3-Storage-569A31?logo=amazons3&logoColor=white)
![CloudFront](https://img.shields.io/badge/CloudFront-CDN-8C4FFF?logo=amazonaws&logoColor=white)
![Cognito](https://img.shields.io/badge/Cognito-Auth-DD344C?logo=amazonaws&logoColor=white)
![Serverless](https://img.shields.io/badge/Serverless-Framework%20v4-FD5750?logo=serverless&logoColor=white)

## About

IntelliLearn is a smart, AI-powered e-learning platform that transforms traditional lecture videos into interactive learning resources — automatically generating transcripts, structured study notes, and quizzes using OpenAI Whisper and GPT. Built entirely on AWS serverless infrastructure, it provides a scalable, cost-efficient, and production-ready solution for modern digital education.

Developed by students of the Department of Information Science and Technology (IST), College of Engineering Guindy (CEG), Anna University, Chennai.

## Key Features

- **AI Video Transcription** — Automatic speech-to-text via OpenAI Whisper on video upload
- **AI Notes Generation** — GPT-4o-mini produces structured study notes from transcripts
- **AI Quiz Creation** — Auto-generated MCQs in JSON format for self-assessment
- **Course Management** — Instructors create courses with topics, videos, and PDF materials
- **Student Enrollment** — Browse, enroll, and access gated content
- **Progress Tracking** — Per-student, per-course progress with timestamps
- **Role-Based Access** — Admin, Instructor, and Student roles via Cognito
- **Real-Time Notifications** — Role-filtered alerts for new courses, enrollments, and uploads
- **PDF Export** — Download AI-generated notes as PDF
- **Study Plans & Summaries** — AI-generated personalized study plans and course overviews
- **Global Content Delivery** — Low-latency video streaming via CloudFront CDN
- **Cost Optimized** — Runs within AWS Free Tier constraints

## Architecture

```
┌──────────────────────────────────────────────────────────────┐
│              Frontend (React — EC2 + Nginx)                    │
└──────────────────────────────┬───────────────────────────────┘
                               │ /api/* (Nginx proxy)
┌──────────────────────────────▼───────────────────────────────┐
│                   API Gateway (HTTP API)                       │
└──────────────────────────────┬───────────────────────────────┘
                               │
          ┌────────────────────┼────────────────────┐
          ▼                                         ▼
┌──────────────────┐                    ┌──────────────────────┐
│  api-final Lambda │                    │ transcribeProcessor   │
│  (All API routes) │                    │ (S3 event trigger)    │
└────┬─────┬───────┘                    └───┬──────┬───────────┘
     │     │                                │      │
     ▼     ▼                                ▼      ▼
┌────────┐ ┌─────────┐              ┌─────────┐ ┌──────────┐
│DynamoDB│ │   S3    │              │ Whisper │ │   GPT    │
│3 Tables│ │+ CloudFront│           │  API    │ │ 4o-mini  │
└────────┘ └─────────┘              └─────────┘ └──────────┘
```

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React, React Router, Axios, Nginx (EC2) |
| Backend | AWS Lambda (Node.js 18), API Gateway |
| Database | DynamoDB (3 tables, on-demand billing) |
| Storage | S3 + CloudFront CDN |
| Auth | Amazon Cognito (JWT, User Groups) |
| AI | OpenAI Whisper (transcription), GPT-4o-mini (notes/quiz) |
| Notifications | Amazon SNS + DynamoDB |
| IaC | Serverless Framework v4 |
| PDF | PDFKit |
| Region | ap-south-1 (Mumbai) |

## Project Structure

```
intellilearn-platform/
├── backend/
│   ├── lambdas/
│   │   ├── api-final.js            # Main API handler (all routes)
│   │   ├── transcribeProcessor.js  # S3-triggered AI pipeline
│   │   └── package.json
│   ├── serverless.yml              # IaC: Lambda, DynamoDB, S3, SNS
│   └── package.json
├── frontend/                       # React SPA (deployed on EC2)
├── reverse_engineering/            # Architecture & business docs
│   ├── business-logic.md
│   ├── architecture.md
│   └── tech-stack.md
└── .gitignore
```

## AWS Services Used

| Service | Role |
|---|---|
| Lambda | API logic + AI processing |
| API Gateway | HTTP API with CORS |
| DynamoDB | Courses, Content, Progress |
| S3 | Video/PDF storage |
| CloudFront | Global content delivery |
| Cognito | Auth & role management |
| SNS | Notification publishing |
| EC2 | Frontend hosting |
| CloudWatch | Logging & debugging |

## Getting Started

### Prerequisites

- Node.js 18+
- AWS CLI configured
- Serverless Framework v4 (`npm i -g serverless`)
- OpenAI API key

### Environment Variables

Create `backend/.env`:

```env
OPENAI_API_KEY=<your_openai_api_key>
```

Other environment variables (Cognito, S3, DynamoDB tables) are configured in `serverless.yml`.

### Deploy Backend

```bash
cd backend
npm install
serverless deploy --stage dev
```

This creates:
- Lambda functions (api-final + transcribeProcessor)
- DynamoDB tables (Courses, Content, Progress)
- S3 bucket (intellilearn-assets-arjun-dev)
- SNS topic (intellilearn-notify-dev)
- API Gateway endpoint

### Deploy Frontend

```bash
cd frontend
npm install
npm run build
# Deploy build/ to EC2 with Nginx
```

Nginx config proxies `/api/*` → API Gateway URL.

## User Roles

| Role | Access |
|---|---|
| **Admin** | Platform analytics, user management, all content |
| **Instructor** | Create/manage own courses, upload videos/materials, view student progress |
| **Student** | Browse courses, enroll, access content, AI notes/quizzes, track progress |

## AI Pipeline

```
1. Instructor uploads video → S3 (uploads/ prefix)
2. S3 triggers transcribeProcessor Lambda
3. Lambda → Whisper API → Transcript
4. Lambda → GPT-4o-mini → Structured notes
5. Lambda → GPT-4o-mini → 5 MCQ quizzes (JSON)
6. Notes + Quizzes → DynamoDB (Content table)
7. Students access notes/quizzes instantly
```

## API Endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/get-presigned-url` | Get secure S3 upload URL |
| GET/POST | `/courses` | List / Create courses |
| GET/DELETE | `/courses/{id}` | Get / Delete course |
| POST | `/enroll` | Enroll in course |
| POST | `/progress` | Update progress |
| GET | `/progress/student` | Student's own progress |
| GET | `/progress/instructor` | Instructor's students' progress |
| GET | `/notifications` | Role-filtered notifications |
| POST | `/courses/{id}/topics/{idx}/ai-notes` | Generate AI notes |
| GET | `/courses/{id}/topics/{idx}/quiz` | Get topic quiz |
| GET | `/courses/{id}/topics/{idx}/notes/pdf` | Download notes PDF |
| POST | `/courses/{id}/ai-summary` | Generate course summary |
| POST | `/courses/{id}/study-plan` | Generate study plan |
| GET | `/admin/analytics` | Platform analytics |

## Documentation

Detailed documentation in `reverse_engineering/`:
- [Business Logic](reverse_engineering/business-logic.md)
- [Architecture](reverse_engineering/architecture.md)
- [Tech Stack](reverse_engineering/tech-stack.md)

## Cost Strategy

The platform is designed to run within AWS Free Tier:
- Lambda: 1M requests/month free
- DynamoDB: On-demand (pay per read/write)
- S3: Low cost per GB
- CloudFront: Free tier + caching
- Cognito: 50K MAU free
- SNS: 1M publishes/month free
- OpenAI: Pay-as-you-go (minimal for demo usage)

## Team

- Arjun G. Sundar (2024179001 – MCA SS)
- Birthavarshini P (2024179006 – MCA SS)
- Sunil V (2024179044 – MCA SS)

Department of Information Science and Technology, CEG, Anna University, Chennai.

## License

This project is licensed under the MIT License.

---

Built with ❤️ using AWS Serverless + OpenAI
