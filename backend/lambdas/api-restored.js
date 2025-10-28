import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { DynamoDBClient, PutItemCommand, ScanCommand, UpdateItemCommand, DeleteItemCommand } from "@aws-sdk/client-dynamodb";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";

const s3 = new S3Client({ region: process.env.AWS_REGION || "ap-south-1" });
const ddb = new DynamoDBClient({ region: process.env.AWS_REGION || "ap-south-1" });
const sns = new SNSClient({ region: process.env.AWS_REGION || "ap-south-1" });

async function sendNotification(message, subject) {
  try {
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
    
    await sns.send(new PublishCommand({
      TopicArn: process.env.NOTIFY_TOPIC_ARN,
      Message: message,
      Subject: subject
    }));
  } catch (error) {
    console.error("Notification failed:", error);
  }
}

const json = (code, obj) => ({
  statusCode: code,
  body: JSON.stringify(obj),
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization"
  }
});

export const handler = async (event) => {
  try {
    const path = event.rawPath || "/";
    const method = event.requestContext?.http?.method || "GET";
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
      
      if (body.coverImageKey) {
        courseItem.coverImageKey = { S: body.coverImageKey };
      }
      
      if (body.topics && Array.isArray(body.topics)) {
        courseItem.topics = { S: JSON.stringify(body.topics) };
      }
      
      await ddb.send(new PutItemCommand({
        TableName: process.env.COURSES_TABLE,
        Item: courseItem
      }));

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
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const topicVideos = contentScan.Items?.filter(i => i.type?.S === "topic-video" && i.courseId?.S === courseId) || [];
      const materials = contentScan.Items?.filter(i => i.type?.S === "material" && i.courseId?.S === courseId) || [];
      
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

    // Get progress for instructors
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

    // Get progress for students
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
      
      return json(201, { materialId });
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
  } catch (error) {
    console.error("Error:", error);
    return json(500, { message: "Internal Server Error", error: error.message });
  }
};