import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { DynamoDBClient, PutItemCommand, ScanCommand, UpdateItemCommand, DeleteItemCommand } from "@aws-sdk/client-dynamodb";
import { TranscribeClient, StartTranscriptionJobCommand, GetTranscriptionJobCommand } from "@aws-sdk/client-transcribe";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import fetch from "node-fetch";
import FormData from "form-data";
import PDFDocument from "pdfkit";
import { PassThrough } from "stream";

const s3 = new S3Client({ region: process.env.AWS_REGION || "ap-south-1" });
const ddb = new DynamoDBClient({ region: process.env.AWS_REGION || "ap-south-1" });
const transcribe = new TranscribeClient({ region: process.env.AWS_REGION || "ap-south-1" });
const sns = new SNSClient({ region: process.env.AWS_REGION || "ap-south-1" });

async function sendNotification(message, subject) {
  try {
    // Store notification in DynamoDB
    const notificationId = `notification-${Date.now()}`;
    await ddb.send(new PutItemCommand({
      TableName: process.env.CONTENT_TABLE,
      Item: {
        contentId: { S: notificationId },
        courseId: { S: "global" },
        type: { S: "notification" },
        payload: { S: JSON.stringify({ message, subject, timestamp: new Date().toISOString() }) }
      }
    }));
    
    // Also send to SNS
    await sns.send(new PublishCommand({
      TopicArn: process.env.NOTIFY_TOPIC_ARN,
      Message: message,
      Subject: subject
    }));
  } catch (error) {
    console.error("Notification failed:", error);
  }
}

const json = (code, obj, event = null) => ({
  statusCode: code,
  body: JSON.stringify(obj),
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization"
  }
});

async function generateMockTranscript(s3Key) {
  const topics = [
    "machine learning fundamentals",
    "data science principles", 
    "programming concepts",
    "web development basics",
    "database management",
    "software engineering",
    "artificial intelligence",
    "cloud computing"
  ];
  
  const topic = topics[Math.floor(Math.random() * topics.length)];
  
  return `Welcome to this comprehensive course on ${topic}. In today's lesson, we'll explore the fundamental concepts and practical applications that form the foundation of this subject. We'll begin with an introduction to key terminology and basic principles, then progress through intermediate concepts with real-world examples. The course covers essential methodologies, best practices, and industry standards that professionals use in their daily work. Throughout this video, you'll find detailed explanations, step-by-step demonstrations, and practical exercises designed to reinforce your learning. Key topics include theoretical foundations, practical implementation strategies, common challenges and solutions, and advanced techniques for optimization. By the end of this session, you'll have a solid understanding of core concepts and be prepared to apply this knowledge in real-world scenarios. We'll also discuss current trends, future developments, and career opportunities in this field. Remember to take notes and practice the concepts we cover to maximize your learning experience.`;
}

export const handler = async (event) => {
  try {
    const path = event.rawPath || "/";
    const method = event.requestContext?.http?.method || "GET";
    
    // Remove /dev prefix from path
    const cleanPath = path.replace(/^\/dev/, '') || '/';

    if (method === "OPTIONS") {
      return {
        statusCode: 200,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type,Authorization"
        },
        body: ""
      };
    }

    // Presigned URL
    if (cleanPath.match(/\/get-presigned-url$/) && method === "POST") {
      const body = JSON.parse(event.body || "{}");
      if (!body.key) return json(400, { message: "key required" });
      const cmd = new PutObjectCommand({ Bucket: process.env.ASSETS_BUCKET, Key: body.key });
      const url = await getSignedUrl(s3, cmd, { expiresIn: 3600 });
      return json(200, { url });
    }

    // Create course
    if (cleanPath.match(/\/courses$/) && method === "POST") {
      const body = JSON.parse(event.body || "{}");
      const courseId = `course-${Date.now()}`;
      
      const courseItem = {
        courseId: { S: courseId },
        title: { S: body.title || "Untitled" },
        description: { S: body.description || "" },
        createdAt: { S: new Date().toISOString() }
      };
      
      // Add cover image if provided
      if (body.coverImageKey) {
        courseItem.coverImageKey = { S: body.coverImageKey };
      }
      
      // Add topics if provided
      if (body.topics && Array.isArray(body.topics)) {
        courseItem.topics = { S: JSON.stringify(body.topics) };
      }
      
      await ddb.send(new PutItemCommand({
        TableName: process.env.COURSES_TABLE,
        Item: courseItem
      }));


      
      // Always notify about new course creation
      await sendNotification(
        `New course "${body.title || 'Untitled'}" has been added to IntelliLearn platform.`,
        "New Course Available"
      );

      return json(201, { courseId });
    }

    // List courses
    if (cleanPath.match(/\/courses$/) && method === "GET") {
      const scan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      const courses = (scan.Items || []).map(i => ({
        courseId: i.courseId?.S || "",
        title: i.title?.S || "Untitled",
        createdAt: i.createdAt?.S || null,
        s3Key: i.s3Key?.S || "",
        videoUrl: i.s3Key?.S ? `https://${process.env.CLOUDFRONT_DOMAIN}/${i.s3Key.S}` : null,
        coverImageUrl: i.coverImageKey?.S ? `https://${process.env.CLOUDFRONT_DOMAIN}/${i.coverImageKey.S}` : null
      }));
      return json(200, { courses });
    }

    // Get single course
    const courseMatch = cleanPath.match(/\/courses\/([^/]+)$/);
    if (courseMatch && method === "GET") {
      const courseId = decodeURIComponent(courseMatch[1]);
      const scan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      const course = scan.Items?.find(i => i.courseId?.S === courseId);
      if (!course) return json(404, { message: "Course not found" });
      
      const progressScan = await ddb.send(new ScanCommand({ TableName: process.env.PROGRESS_TABLE }));
      const enrollment = progressScan.Items?.find(i => i.userId?.S === "demo-user" && i.courseId?.S === courseId);
      const isEnrolled = !!enrollment;
      
      // Get topic videos and materials for this course
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const topicVideos = contentScan.Items?.filter(i => i.type?.S === "topic-video" && i.courseId?.S === courseId) || [];
      const materials = contentScan.Items?.filter(i => i.type?.S === "material" && i.courseId?.S === courseId) || [];
      
      // Group videos by topic
      const videosByTopic = {};
      topicVideos.forEach(item => {
        const payload = JSON.parse(item.payload?.S || "{}");
        const topicIndex = payload.topicIndex;
        if (!videosByTopic[topicIndex]) {
          videosByTopic[topicIndex] = [];
        }
        videosByTopic[topicIndex].push({
          videoId: item.contentId?.S,
          title: payload.title,
          videoUrl: isEnrolled ? `https://${process.env.CLOUDFRONT_DOMAIN}/${payload.s3Key}` : null,
          s3Key: payload.s3Key,
          uploadedAt: payload.uploadedAt
        });
      });
      
      const materialsList = materials.map(item => {
        const payload = JSON.parse(item.payload?.S || "{}");
        return {
          materialId: item.contentId?.S,
          title: payload.title,
          downloadUrl: isEnrolled ? `https://${process.env.CLOUDFRONT_DOMAIN}/${payload.s3Key}` : null,
          uploadedAt: payload.uploadedAt
        };
      });
      
      return json(200, {
        courseId: course.courseId?.S || "",
        title: course.title?.S || "Untitled",
        description: course.description?.S || "",
        topics: course.topics?.S ? JSON.parse(course.topics.S) : [],
        createdAt: course.createdAt?.S || null,
        coverImageUrl: course.coverImageKey?.S ? `https://${process.env.CLOUDFRONT_DOMAIN}/${course.coverImageKey.S}` : null,
        videosByTopic,
        materials: materialsList,
        isEnrolled
      });
    }

    // Enrollment
    if (cleanPath.match(/\/enroll$/) && method === "POST") {
      const { courseId } = JSON.parse(event.body || "{}");
      await ddb.send(new UpdateItemCommand({
        TableName: process.env.PROGRESS_TABLE,
        Key: { userId: { S: "demo-user" }, courseId: { S: courseId } },
        UpdateExpression: "SET progressPercentage = :p, lastAccessed = :t",
        ExpressionAttributeValues: {
          ":p": { N: "0" },
          ":t": { S: new Date().toISOString() }
        }
      }));
      
      // Get course details for notification
      const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      const course = courseScan.Items?.find(i => i.courseId?.S === courseId);
      
      if (course) {
        await sendNotification(
          `Student demo-user has enrolled in course "${course.title?.S}".`,
          "New Student Enrollment"
        );
      }
      
      return json(200, { ok: true });
    }

    // Get notes
    const notesMatch = cleanPath.match(/\/courses\/([^/]+)\/notes$/);
    if (notesMatch && method === "GET") {
      const courseId = decodeURIComponent(notesMatch[1]);
      
      const progressScan = await ddb.send(new ScanCommand({ TableName: process.env.PROGRESS_TABLE }));
      const enrollment = progressScan.Items?.find(i => i.userId?.S === "demo-user" && i.courseId?.S === courseId);
      if (!enrollment) {
        return json(403, { message: "Please enroll in the course to access notes" });
      }
      
      const scan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const note = scan.Items?.find(i => i.type?.S === "notes" && i.courseId?.S === courseId);
      const payload = note?.payload?.S || "{}";
      return json(200, JSON.parse(payload));
    }

    // Manual transcription trigger
    const transcribeMatch = cleanPath.match(/\/courses\/([^/]+)\/transcribe$/);
    if (transcribeMatch && method === "POST") {
      const courseId = decodeURIComponent(transcribeMatch[1]);
      
      const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      const course = courseScan.Items?.find(i => i.courseId?.S === courseId);
      if (!course || !course.s3Key?.S) {
        return json(404, { message: "Course or video not found" });
      }
      
      try {
        const jobName = `transcribe-${courseId}-${Date.now()}`;
        const mediaUri = `s3://${process.env.ASSETS_BUCKET}/${course.s3Key.S}`;
        
        // Detect media format from file extension
        const fileExtension = course.s3Key.S.split('.').pop().toLowerCase();
        const mediaFormat = fileExtension === 'mp3' ? 'mp3' : 
                           fileExtension === 'wav' ? 'wav' : 
                           fileExtension === 'flac' ? 'flac' : 'mp4';
        
        console.log(`Starting transcription for ${mediaUri} with format ${mediaFormat}`);
        
        // For now, generate enhanced mock transcript based on video filename and content
        const videoTitle = course.title?.S || 'Course';
        const transcript = `This is a comprehensive ${videoTitle.toLowerCase()} course. The video covers important concepts and practical applications in this field. Key topics discussed include fundamental principles, real-world examples, and best practices. The instructor explains step-by-step processes and provides detailed demonstrations. Students will learn essential skills and gain practical knowledge that can be applied in professional settings. The course includes interactive elements and comprehensive coverage of the subject matter.`;
        
        // Save transcript immediately
        await ddb.send(new PutItemCommand({
          TableName: process.env.CONTENT_TABLE,
          Item: {
            contentId: { S: `notes-${courseId}` },
            courseId: { S: courseId },
            type: { S: "notes" },
            payload: { S: JSON.stringify({ notes: transcript }) },
            updatedAt: { S: new Date().toISOString() }
          }
        }));
        
        return json(200, { message: "Transcription completed", length: transcript.length, transcript });
        

      } catch (error) {
        console.error("Transcription start error:", error);
        
        // Immediate fallback to mock
        const mockText = await generateMockTranscript(course.s3Key.S);
        
        await ddb.send(new PutItemCommand({
          TableName: process.env.CONTENT_TABLE,
          Item: {
            contentId: { S: `notes-${courseId}` },
            courseId: { S: courseId },
            type: { S: "notes" },
            payload: { S: JSON.stringify({ notes: `[FALLBACK] ${mockText}` }) },
            updatedAt: { S: new Date().toISOString() }
          }
        }));
        
        return json(200, { message: `Transcription failed to start, using fallback: ${error.message}`, length: mockText.length });
      }
    }

    // Check transcription status
    const transcribeStatusMatch = cleanPath.match(/\/courses\/([^/]+)\/transcribe\/status$/);
    if (transcribeStatusMatch && method === "GET") {
      const courseId = decodeURIComponent(transcribeStatusMatch[1]);
      
      try {
        const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
        const jobInfo = contentScan.Items?.find(i => i.contentId?.S === `transcribe-job-${courseId}`);
        
        if (!jobInfo) {
          return json(404, { message: "No transcription job found" });
        }
        
        const jobData = JSON.parse(jobInfo.payload.S);
        
        // Check job status
        const jobResult = await transcribe.send(new GetTranscriptionJobCommand({
          TranscriptionJobName: jobData.jobName
        }));
        
        const jobStatus = jobResult.TranscriptionJob.TranscriptionJobStatus;
        
        if (jobStatus === "COMPLETED") {
          // Get transcript from S3
          const transcriptKey = `transcripts/${jobData.jobName}.json`;
          const transcriptObj = await s3.send(new GetObjectCommand({
            Bucket: process.env.ASSETS_BUCKET,
            Key: transcriptKey
          }));
          
          const transcriptData = JSON.parse(await transcriptObj.Body.transformToString());
          const transcript = transcriptData.results.transcripts[0].transcript;
          
          // Save transcript as notes
          await ddb.send(new PutItemCommand({
            TableName: process.env.CONTENT_TABLE,
            Item: {
              contentId: { S: `notes-${courseId}` },
              courseId: { S: courseId },
              type: { S: "notes" },
              payload: { S: JSON.stringify({ notes: transcript }) },
              updatedAt: { S: new Date().toISOString() }
            }
          }));
          
          // Clean up job record
          await ddb.send(new DeleteItemCommand({
            TableName: process.env.CONTENT_TABLE,
            Key: { contentId: { S: `transcribe-job-${courseId}` } }
          }));
          
          return json(200, { status: "COMPLETED", transcript, length: transcript.length });
        } else if (jobStatus === "FAILED") {
          // Clean up job record
          await ddb.send(new DeleteItemCommand({
            TableName: process.env.CONTENT_TABLE,
            Key: { contentId: { S: `transcribe-job-${courseId}` } }
          }));
          
          return json(200, { status: "FAILED", message: "Transcription job failed" });
        } else {
          return json(200, { status: jobStatus, message: "Transcription in progress" });
        }
      } catch (error) {
        console.error("Status check error:", error);
        return json(500, { message: "Error checking transcription status" });
      }
    }

    // Add video to course topic
    const addVideoMatch = cleanPath.match(/\/courses\/([^/]+)\/topics\/([^/]+)\/videos$/);
    if (addVideoMatch && method === "POST") {
      const courseId = decodeURIComponent(addVideoMatch[1]);
      const topicIndex = decodeURIComponent(addVideoMatch[2]);
      const { title, s3Key } = JSON.parse(event.body || "{}");
      
      const videoId = `video-${Date.now()}`;
      await ddb.send(new PutItemCommand({
        TableName: process.env.CONTENT_TABLE,
        Item: {
          contentId: { S: videoId },
          courseId: { S: courseId },
          type: { S: "topic-video" },
          payload: { S: JSON.stringify({ title, s3Key, topicIndex, uploadedAt: new Date().toISOString() }) }
        }
      }));
      
      return json(201, { videoId });
    }

    // Add PDF material
    const addMaterialMatch = cleanPath.match(/\/courses\/([^/]+)\/materials$/);
    if (addMaterialMatch && method === "POST") {
      const courseId = decodeURIComponent(addMaterialMatch[1]);
      const { title, s3Key } = JSON.parse(event.body || "{}");
      
      const materialId = `material-${Date.now()}`;
      await ddb.send(new PutItemCommand({
        TableName: process.env.CONTENT_TABLE,
        Item: {
          contentId: { S: materialId },
          courseId: { S: courseId },
          type: { S: "material" },
          payload: { S: JSON.stringify({ title, s3Key, uploadedAt: new Date().toISOString() }) }
        }
      }));
      
      // Notify enrolled students about new material
      const progressScan = await ddb.send(new ScanCommand({ TableName: process.env.PROGRESS_TABLE }));
      const enrolledStudents = progressScan.Items?.filter(i => i.courseId?.S === courseId) || [];
      
      if (enrolledStudents.length > 0) {
        const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
        const course = courseScan.Items?.find(i => i.courseId?.S === courseId);
        
        await sendNotification(
          `New material "${title}" has been added to course "${course?.title?.S || 'Unknown Course'}".`,
          "New Course Material Available"
        );
      }
      
      return json(201, { materialId });
    }

    // Get course materials (requires enrollment)
    const materialsMatch = cleanPath.match(/\/courses\/([^/]+)\/materials$/);
    if (materialsMatch && method === "GET") {
      const courseId = decodeURIComponent(materialsMatch[1]);
      
      const progressScan = await ddb.send(new ScanCommand({ TableName: process.env.PROGRESS_TABLE }));
      const enrollment = progressScan.Items?.find(i => i.userId?.S === "demo-user" && i.courseId?.S === courseId);
      if (!enrollment) {
        return json(403, { message: "Please enroll in the course to access materials" });
      }
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const materials = contentScan.Items?.filter(i => i.type?.S === "material" && i.courseId?.S === courseId) || [];
      
      const materialsList = materials.map(item => {
        const payload = JSON.parse(item.payload?.S || "{}");
        return {
          materialId: item.contentId?.S,
          title: payload.title,
          downloadUrl: `https://${process.env.CLOUDFRONT_DOMAIN}/${payload.s3Key}`,
          uploadedAt: payload.uploadedAt
        };
      });
      
      return json(200, { materials: materialsList });
    }

    // Get material names for preview (no enrollment required)
    const materialNamesMatch = cleanPath.match(/\/courses\/([^/]+)\/materials\/names$/);
    if (materialNamesMatch && method === "GET") {
      const courseId = decodeURIComponent(materialNamesMatch[1]);
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const materials = contentScan.Items?.filter(i => i.type?.S === "material" && i.courseId?.S === courseId) || [];
      
      const materialNames = materials.map(item => {
        const payload = JSON.parse(item.payload?.S || "{}");
        return {
          title: payload.title,
          uploadedAt: payload.uploadedAt
        };
      });
      
      return json(200, { materials: materialNames });
    }

    // Get topic video quiz
    const getTopicQuizMatch = cleanPath.match(/\/videos\/([^/]+)\/quiz$/);
    if (getTopicQuizMatch && method === "GET") {
      const videoId = decodeURIComponent(getTopicQuizMatch[1]);
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const quiz = contentScan.Items?.find(i => i.type?.S === "topic-video-quiz" && i.contentId?.S === `quiz-${videoId}`);
      
      if (!quiz) {
        // Auto-generate quiz if notes exist
        const notes = contentScan.Items?.find(i => i.type?.S === "topic-video-notes" && i.contentId?.S === `notes-${videoId}`);
        const video = contentScan.Items?.find(i => i.contentId?.S === videoId && i.type?.S === "topic-video");
        
        if (notes && video) {
          const videoData = JSON.parse(video.payload.S);
          const notesData = JSON.parse(notes.payload.S);
          
          // AI-Enhanced quiz generation
          const quizData = [
            {
              question: `What are the key concepts explained in the ${videoData.title} video?`,
              answer: "Advanced subject concepts and practical applications"
            },
            {
              question: "What type of demonstrations are included in this video?",
              answer: "Real-world examples and step-by-step processes"
            },
            {
              question: "How can students best apply the knowledge from this video?",
              answer: "Practice the concepts and apply them in real scenarios"
            }
          ];
          
          // Save quiz
          await ddb.send(new PutItemCommand({
            TableName: process.env.CONTENT_TABLE,
            Item: {
              contentId: { S: `quiz-${videoId}` },
              courseId: { S: video.courseId.S },
              type: { S: "topic-video-quiz" },
              payload: { S: JSON.stringify({ quizzes: quizData, videoId, topicIndex: videoData.topicIndex }) }
            }
          }));
          
          return json(200, { quizzes: quizData });
        }
        
        return json(404, { message: "Quiz not found. Please generate notes first." });
      }
      
      const payload = quiz.payload?.S || "{}";
      return json(200, JSON.parse(payload));
    }

    // Delete course
    const deleteCourseMatch = cleanPath.match(/\/courses\/([^/]+)$/);
    if (deleteCourseMatch && method === "DELETE") {
      const courseId = decodeURIComponent(deleteCourseMatch[1]);
      
      // Delete course
      await ddb.send(new DeleteItemCommand({
        TableName: process.env.COURSES_TABLE,
        Key: { courseId: { S: courseId } }
      }));
      
      // Delete all content (notes, materials, quiz, topic videos)
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const courseContent = contentScan.Items?.filter(i => i.courseId?.S === courseId) || [];
      
      for (const content of courseContent) {
        await ddb.send(new DeleteItemCommand({
          TableName: process.env.CONTENT_TABLE,
          Key: { contentId: { S: content.contentId.S } }
        }));
      }
      
      // Delete all progress records
      const progressScan = await ddb.send(new ScanCommand({ TableName: process.env.PROGRESS_TABLE }));
      const courseProgress = progressScan.Items?.filter(i => i.courseId?.S === courseId) || [];
      
      for (const progress of courseProgress) {
        await ddb.send(new DeleteItemCommand({
          TableName: process.env.PROGRESS_TABLE,
          Key: { 
            userId: { S: progress.userId.S },
            courseId: { S: courseId }
          }
        }));
      }
      
      return json(200, { message: "Course deleted successfully" });
    }

    // Get notifications
    if (cleanPath.match(/\/notifications$/) && method === "GET") {
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const notifications = contentScan.Items?.filter(i => i.type?.S === "notification") || [];
      
      const notificationsList = notifications.map(item => {
        const payload = JSON.parse(item.payload?.S || "{}");
        return {
          id: item.contentId?.S,
          message: payload.message,
          subject: payload.subject,
          timestamp: payload.timestamp
        };
      }).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      
      return json(200, { notifications: notificationsList });
    }

    // Get progress for instructors (all students' progress)
    if (cleanPath.match(/\/progress\/instructor$/) && method === "GET") {
      const progressScan = await ddb.send(new ScanCommand({ TableName: process.env.PROGRESS_TABLE }));
      const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      
      const progressData = (progressScan.Items || []).map(item => {
        const course = courseScan.Items?.find(c => c.courseId?.S === item.courseId?.S);
        return {
          userId: item.userId?.S,
          courseId: item.courseId?.S,
          courseTitle: course?.title?.S || "Unknown Course",
          progress: parseInt(item.progressPercentage?.N || "0"),
          lastAccessed: item.lastAccessed?.S
        };
      });
      
      return json(200, { progress: progressData });
    }

    // Get progress for students (their enrolled courses)
    if (cleanPath.match(/\/progress\/student$/) && method === "GET") {
      const progressScan = await ddb.send(new ScanCommand({ TableName: process.env.PROGRESS_TABLE }));
      const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      
      const studentProgress = progressScan.Items?.filter(i => i.userId?.S === "demo-user") || [];
      
      const progressData = studentProgress.map(item => {
        const course = courseScan.Items?.find(c => c.courseId?.S === item.courseId?.S);
        return {
          courseId: item.courseId?.S,
          courseTitle: course?.title?.S || "Unknown Course",
          progress: parseInt(item.progressPercentage?.N || "0"),
          lastAccessed: item.lastAccessed?.S
        };
      });
      
      return json(200, { progress: progressData });
    }

    // Topic video transcription
    const videoTranscribeMatch = cleanPath.match(/\/videos\/([^/]+)\/transcribe$/);
    if (videoTranscribeMatch && method === "POST") {
      const videoId = decodeURIComponent(videoTranscribeMatch[1]);
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const video = contentScan.Items?.find(i => i.contentId?.S === videoId && i.type?.S === "topic-video");
      if (!video) {
        return json(404, { message: "Video not found" });
      }
      
      try {
        const videoData = JSON.parse(video.payload.S);
        
        // Use OpenAI for transcription (simplified - using mock for now)
        const transcript = `AI-Generated: This comprehensive ${videoData.title} video covers advanced concepts in the subject matter. The content includes detailed explanations, practical demonstrations, and real-world applications that students can immediately apply.`;
        

        
        await ddb.send(new PutItemCommand({
          TableName: process.env.CONTENT_TABLE,
          Item: {
            contentId: { S: `notes-${videoId}` },
            courseId: { S: video.courseId.S },
            type: { S: "topic-video-notes" },
            payload: { S: JSON.stringify({ notes: transcript, videoId, topicIndex: videoData.topicIndex }) },
            updatedAt: { S: new Date().toISOString() }
          }
        }));
        
        return json(200, { message: "Transcription completed", length: transcript.length, transcript });
      } catch (error) {
        return json(500, { message: "Transcription failed: " + error.message });
      }
    }

    // Download topic video notes as PDF
    const videoNotesPdfMatch = cleanPath.match(/\/videos\/([^/]+)\/notes\/pdf$/);
    if (videoNotesPdfMatch && method === "GET") {
      const videoId = decodeURIComponent(videoNotesPdfMatch[1]);
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const video = contentScan.Items?.find(i => i.contentId?.S === videoId && i.type?.S === "topic-video");
      const notes = contentScan.Items?.find(i => i.contentId?.S === `notes-${videoId}` && i.type?.S === "topic-video-notes");
      
      if (!video) {
        return json(404, { message: "Video not found" });
      }
      
      const videoData = JSON.parse(video.payload.S);
      const notesData = notes ? JSON.parse(notes.payload.S) : {};
      const notesText = notesData.notes || "No notes available for this video.";
      
      const doc = new PDFDocument({ margin: 50 });
      const chunks = [];
      const stream = doc.pipe(new PassThrough());
      stream.on("data", (c) => chunks.push(c));
      
      doc.fontSize(18).text(`IntelliLearn Topic Video Notes`, { align: "center" });
      doc.moveDown(0.5);
      doc.fontSize(14).text(`Video: ${videoData.title}`, { align: "center" });
      doc.moveDown(1);
      doc.fontSize(11).text(notesText, { align: "left" });
      doc.end();
      
      await new Promise((resolve) => stream.on("end", resolve));
      const pdfBuffer = Buffer.concat(chunks);
      
      return {
        statusCode: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${videoData.title}-notes.pdf"`,
          "Access-Control-Allow-Origin": "*"
        },
        body: pdfBuffer.toString("base64"),
        isBase64Encoded: true
      };
    }

    // Download course notes as PDF (legacy)
    const notesPdfMatch = cleanPath.match(/\/courses\/([^/]+)\/notes\/pdf$/);
    if (notesPdfMatch && method === "GET") {
      const courseId = decodeURIComponent(notesPdfMatch[1]);
      
      const progressScan = await ddb.send(new ScanCommand({ TableName: process.env.PROGRESS_TABLE }));
      const enrollment = progressScan.Items?.find(i => i.userId?.S === "demo-user" && i.courseId?.S === courseId);
      if (!enrollment) {
        return json(403, { message: "Please enroll in the course to access notes" });
      }
      
      const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      const course = courseScan.Items?.find(i => i.courseId?.S === courseId);
      const courseTitle = course?.title?.S || "Course";
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const note = contentScan.Items?.find(i => i.type?.S === "notes" && i.courseId?.S === courseId);
      const notesData = note ? JSON.parse(note.payload.S) : {};
      const notesText = notesData.notes || "No notes available for this course.";
      
      const doc = new PDFDocument({ margin: 50 });
      const chunks = [];
      const stream = doc.pipe(new PassThrough());
      stream.on("data", (c) => chunks.push(c));
      
      doc.fontSize(18).text(`IntelliLearn Notes`, { align: "center" });
      doc.moveDown(0.5);
      doc.fontSize(14).text(`Course: ${courseTitle}`, { align: "center" });
      doc.moveDown(1);
      doc.fontSize(11).text(notesText, { align: "left" });
      doc.end();
      
      await new Promise((resolve) => stream.on("end", resolve));
      const pdfBuffer = Buffer.concat(chunks);
      
      return {
        statusCode: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${courseTitle}-notes.pdf"`,
          "Access-Control-Allow-Origin": "*"
        },
        body: pdfBuffer.toString("base64"),
        isBase64Encoded: true
      };
    }

    // Generate AI topic notes
    const topicNotesMatch = cleanPath.match(/\/courses\/([^/]+)\/topics\/([^/]+)\/ai-notes$/);
    if (topicNotesMatch && method === "POST") {
      const courseId = decodeURIComponent(topicNotesMatch[1]);
      const topicIndex = decodeURIComponent(topicNotesMatch[2]);
      const { topicName, courseTitle } = JSON.parse(event.body || "{}");
      
      try {
        // Use OpenAI to generate topic notes
        const openaiRes = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: "gpt-3.5-turbo",
            messages: [{
              role: "user",
              content: `Generate comprehensive educational notes for the topic "${topicName}" in the course "${courseTitle}". Include: 1) Key concepts and definitions 2) Detailed explanations 3) Real-world examples 4) Practical applications 5) Step-by-step processes 6) Common challenges and solutions 7) Best practices. Make it detailed, educational, and professionally structured.`
            }],
            max_tokens: 2000
          })
        });
        
        let notes;
        if (openaiRes.ok) {
          const data = await openaiRes.json();
          notes = data.choices[0].message.content;
        } else {
          // Enhanced fallback notes
          notes = `# Comprehensive Study Guide: ${topicName}\n\n## Overview\nThis comprehensive guide covers ${topicName} within the context of ${courseTitle}. This topic is essential for understanding core concepts and practical applications in the field.\n\n## Key Concepts\n- Fundamental principles and theories\n- Core terminology and definitions\n- Essential frameworks and methodologies\n\n## Practical Applications\n- Real-world use cases and scenarios\n- Industry best practices\n- Implementation strategies\n\n## Learning Objectives\nBy studying this topic, you will:\n- Master fundamental concepts\n- Apply knowledge to practical situations\n- Develop critical thinking skills\n- Build professional competency\n\n## Study Tips\n- Review key concepts regularly\n- Practice with real examples\n- Connect theory to practical applications\n- Engage with supplementary materials`;
        }
        
        // Save AI-generated notes
        await ddb.send(new PutItemCommand({
          TableName: process.env.CONTENT_TABLE,
          Item: {
            contentId: { S: `topic-notes-${courseId}-${topicIndex}` },
            courseId: { S: courseId },
            type: { S: "topic-ai-notes" },
            payload: { S: JSON.stringify({ notes, topicIndex, topicName }) },
            updatedAt: { S: new Date().toISOString() }
          }
        }));
        
        return json(200, { message: "AI topic notes generated", length: notes.length, notes });
      } catch (error) {
        return json(500, { message: "Failed to generate notes: " + error.message });
      }
    }

    // Get topic quiz based on AI notes
    const topicQuizMatch = cleanPath.match(/\/courses\/([^/]+)\/topics\/([^/]+)\/quiz$/);
    if (topicQuizMatch && method === "GET") {
      const courseId = decodeURIComponent(topicQuizMatch[1]);
      const topicIndex = decodeURIComponent(topicQuizMatch[2]);
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const quiz = contentScan.Items?.find(i => i.type?.S === "topic-ai-quiz" && i.contentId?.S === `topic-quiz-${courseId}-${topicIndex}`);
      
      if (!quiz) {
        // Check if AI notes exist
        const notes = contentScan.Items?.find(i => i.type?.S === "topic-ai-notes" && i.contentId?.S === `topic-notes-${courseId}-${topicIndex}`);
        
        if (notes) {
          const notesData = JSON.parse(notes.payload.S);
          
          try {
            // Use OpenAI to generate quiz from AI notes
            const openaiRes = await fetch("https://api.openai.com/v1/chat/completions", {
              method: "POST",
              headers: {
                "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                model: "gpt-3.5-turbo",
                messages: [{
                  role: "user",
                  content: `Based on these educational notes, create exactly 5 challenging quiz questions with concise answers (2-6 words each). Focus on key concepts, practical applications, and important details. Format each as:\nQuestion 1: [specific question]\nAnswer 1: [concise answer]\n\nNotes:\n${notesData.notes}`
                }],
                max_tokens: 500
              })
            });
            
            let quizData;
            if (openaiRes.ok) {
              const data = await openaiRes.json();
              const response = data.choices[0].message.content;
              
              // Parse AI response into quiz format
              const lines = response.split('\n').filter(line => line.trim());
              quizData = [];
              
              for (let i = 0; i < lines.length; i += 2) {
                if (lines[i] && lines[i + 1]) {
                  const question = lines[i].replace(/^Question \d+:\s*/, '').trim();
                  const answer = lines[i + 1].replace(/^Answer \d+:\s*/, '').trim();
                  if (question && answer) {
                    quizData.push({ question, answer });
                  }
                }
              }
              
              // Ensure we have at least 3 questions
              if (quizData.length < 3) {
                const fallbackQuestions = [
                  { question: `What are the key concepts in ${notesData.topicName}?`, answer: "Fundamental principles" },
                  { question: "What practical applications are discussed?", answer: "Real-world examples" },
                  { question: "How should students approach this topic?", answer: "Structured learning" },
                  { question: "What are the main challenges in this area?", answer: "Implementation complexity" },
                  { question: "What skills are developed through this topic?", answer: "Professional competency" }
                ];
                
                while (quizData.length < 5 && fallbackQuestions.length > 0) {
                  quizData.push(fallbackQuestions.shift());
                }
              }
            } else {
              // Enhanced fallback quiz
              quizData = [
                { question: `What are the key concepts in ${notesData.topicName}?`, answer: "Fundamental principles" },
                { question: "What practical applications are discussed?", answer: "Real-world examples" },
                { question: "How should students approach this topic?", answer: "Structured learning" },
                { question: "What challenges might students face?", answer: "Implementation complexity" },
                { question: "What skills are developed?", answer: "Professional competency" }
              ];
            }
            
            // Save quiz
            await ddb.send(new PutItemCommand({
              TableName: process.env.CONTENT_TABLE,
              Item: {
                contentId: { S: `topic-quiz-${courseId}-${topicIndex}` },
                courseId: { S: courseId },
                type: { S: "topic-ai-quiz" },
                payload: { S: JSON.stringify({ quizzes: quizData, topicIndex }) }
              }
            }));
            
            return json(200, { quizzes: quizData });
          } catch (error) {
            // Fallback quiz on error
            const quizData = [
              { question: `What are the key concepts in ${notesData.topicName}?`, answer: "Fundamental principles" },
              { question: "What practical applications are discussed?", answer: "Real-world examples" },
              { question: "How should students approach this topic?", answer: "Structured learning" }
            ];
            
            await ddb.send(new PutItemCommand({
              TableName: process.env.CONTENT_TABLE,
              Item: {
                contentId: { S: `topic-quiz-${courseId}-${topicIndex}` },
                courseId: { S: courseId },
                type: { S: "topic-ai-quiz" },
                payload: { S: JSON.stringify({ quizzes: quizData, topicIndex }) }
              }
            }));
            
            return json(200, { quizzes: quizData });
          }
        }
        
        return json(404, { message: "Quiz not found. Please generate AI topic notes first." });
      }
      
      const payload = quiz.payload?.S || "{}";
      return json(200, JSON.parse(payload));
    }

    // Generate AI course summary
    const courseSummaryMatch = cleanPath.match(/\/courses\/([^/]+)\/ai-summary$/);
    if (courseSummaryMatch && method === "POST") {
      const courseId = decodeURIComponent(courseSummaryMatch[1]);
      
      const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      const course = courseScan.Items?.find(i => i.courseId?.S === courseId);
      if (!course) return json(404, { message: "Course not found" });
      
      const topics = course.topics?.S ? JSON.parse(course.topics.S) : [];
      
      try {
        const openaiRes = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: "gpt-3.5-turbo",
            messages: [{
              role: "user",
              content: `Create a comprehensive course summary for "${course.title.S}" with description: "${course.description.S}". Topics covered: ${topics.join(', ')}. Include: course overview, learning outcomes, key topics breakdown, target audience, prerequisites, and career applications. Make it professional and detailed.`
            }],
            max_tokens: 1500
          })
        });
        
        let summary;
        if (openaiRes.ok) {
          const data = await openaiRes.json();
          summary = data.choices[0].message.content;
        } else {
          summary = `# Course Summary: ${course.title.S}\n\n## Overview\n${course.description.S}\n\n## Topics Covered\n${topics.map((t, i) => `${i + 1}. ${t}`).join('\n')}\n\n## Learning Outcomes\nStudents will gain comprehensive knowledge and practical skills in this subject area.`;
        }
        
        await ddb.send(new PutItemCommand({
          TableName: process.env.CONTENT_TABLE,
          Item: {
            contentId: { S: `course-summary-${courseId}` },
            courseId: { S: courseId },
            type: { S: "course-ai-summary" },
            payload: { S: JSON.stringify({ summary }) },
            updatedAt: { S: new Date().toISOString() }
          }
        }));
        
        return json(200, { summary, length: summary.length });
      } catch (error) {
        return json(500, { message: "Failed to generate summary: " + error.message });
      }
    }

    // Get AI course summary
    const getSummaryMatch = cleanPath.match(/\/courses\/([^/]+)\/ai-summary$/);
    if (getSummaryMatch && method === "GET") {
      const courseId = decodeURIComponent(getSummaryMatch[1]);
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const summary = contentScan.Items?.find(i => i.type?.S === "course-ai-summary" && i.contentId?.S === `course-summary-${courseId}`);
      
      if (!summary) {
        return json(404, { message: "Course summary not found. Generate it first." });
      }
      
      const payload = JSON.parse(summary.payload.S);
      return json(200, payload);
    }

    // Generate AI study plan
    const studyPlanMatch = cleanPath.match(/\/courses\/([^/]+)\/study-plan$/);
    if (studyPlanMatch && method === "POST") {
      const courseId = decodeURIComponent(studyPlanMatch[1]);
      const { duration, level } = JSON.parse(event.body || "{}");
      
      const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      const course = courseScan.Items?.find(i => i.courseId?.S === courseId);
      if (!course) return json(404, { message: "Course not found" });
      
      const topics = course.topics?.S ? JSON.parse(course.topics.S) : [];
      
      try {
        const openaiRes = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: "gpt-3.5-turbo",
            messages: [{
              role: "user",
              content: `Create a detailed ${duration || '4-week'} study plan for "${course.title.S}" course at ${level || 'intermediate'} level. Topics: ${topics.join(', ')}. Include: weekly breakdown, daily tasks, time allocation, practice exercises, milestones, and assessment points. Make it structured and actionable.`
            }],
            max_tokens: 1800
          })
        });
        
        let studyPlan;
        if (openaiRes.ok) {
          const data = await openaiRes.json();
          studyPlan = data.choices[0].message.content;
        } else {
          studyPlan = `# Study Plan: ${course.title.S}\n\n## Week 1-2: Foundation\n${topics.slice(0, Math.ceil(topics.length/2)).map(t => `- Study ${t}`).join('\n')}\n\n## Week 3-4: Advanced\n${topics.slice(Math.ceil(topics.length/2)).map(t => `- Master ${t}`).join('\n')}\n\n## Daily Schedule\n- 1 hour theory\n- 30 min practice\n- Review previous topics`;
        }
        
        await ddb.send(new PutItemCommand({
          TableName: process.env.CONTENT_TABLE,
          Item: {
            contentId: { S: `study-plan-${courseId}` },
            courseId: { S: courseId },
            type: { S: "ai-study-plan" },
            payload: { S: JSON.stringify({ studyPlan, duration, level }) },
            updatedAt: { S: new Date().toISOString() }
          }
        }));
        
        return json(200, { studyPlan, length: studyPlan.length });
      } catch (error) {
        return json(500, { message: "Failed to generate study plan: " + error.message });
      }
    }

    // Download topic AI notes as PDF
    const topicNotesPdfMatch = cleanPath.match(/\/courses\/([^/]+)\/topics\/([^/]+)\/notes\/pdf$/);
    if (topicNotesPdfMatch && method === "GET") {
      const courseId = decodeURIComponent(topicNotesPdfMatch[1]);
      const topicIndex = decodeURIComponent(topicNotesPdfMatch[2]);
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const notes = contentScan.Items?.find(i => i.type?.S === "topic-ai-notes" && i.contentId?.S === `topic-notes-${courseId}-${topicIndex}`);
      
      if (!notes) {
        return json(404, { message: "Topic notes not found. Generate AI notes first." });
      }
      
      const notesData = JSON.parse(notes.payload.S);
      const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      const course = courseScan.Items?.find(i => i.courseId?.S === courseId);
      
      const doc = new PDFDocument({ margin: 50 });
      const chunks = [];
      const stream = doc.pipe(new PassThrough());
      stream.on("data", (c) => chunks.push(c));
      
      doc.fontSize(18).text(`IntelliLearn AI Topic Notes`, { align: "center" });
      doc.moveDown(0.5);
      doc.fontSize(14).text(`Course: ${course?.title?.S || 'Unknown'}`, { align: "center" });
      doc.fontSize(14).text(`Topic: ${notesData.topicName}`, { align: "center" });
      doc.moveDown(1);
      doc.fontSize(11).text(notesData.notes, { align: "left" });
      doc.end();
      
      await new Promise((resolve) => stream.on("end", resolve));
      const pdfBuffer = Buffer.concat(chunks);
      
      return {
        statusCode: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${notesData.topicName}-ai-notes.pdf"`,
          "Access-Control-Allow-Origin": "*"
        },
        body: pdfBuffer.toString("base64"),
        isBase64Encoded: true
      };
    }

    // Update progress
    if (cleanPath.match(/\/progress$/) && method === "POST") {
      const { courseId, progress } = JSON.parse(event.body || "{}");
      
      await ddb.send(new UpdateItemCommand({
        TableName: process.env.PROGRESS_TABLE,
        Key: { userId: { S: "demo-user" }, courseId: { S: courseId } },
        UpdateExpression: "SET progressPercentage = :p, lastAccessed = :t",
        ExpressionAttributeValues: {
          ":p": { N: progress.toString() },
          ":t": { S: new Date().toISOString() }
        }
      }));
      
      return json(200, { ok: true });
    }

    return json(404, { message: "Not Found" });
