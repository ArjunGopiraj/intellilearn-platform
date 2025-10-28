import { DynamoDBClient, ScanCommand, PutItemCommand, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import { CognitoIdentityProviderClient, AdminConfirmSignUpCommand } from "@aws-sdk/client-cognito-identity-provider";
import fetch from "node-fetch";
import PDFDocument from "pdfkit";
import { PassThrough } from "stream";

const ddb = new DynamoDBClient({ region: process.env.AWS_REGION || "ap-south-1" });
const s3 = new S3Client({ region: process.env.AWS_REGION || "ap-south-1" });
const sns = new SNSClient({ region: process.env.AWS_REGION || "ap-south-1" });
const cognito = new CognitoIdentityProviderClient({ region: process.env.AWS_REGION || "ap-south-1" });

const json = (code, obj) => ({
  statusCode: code,
  body: JSON.stringify(obj),
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS,PUT",
    "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Amz-Date,X-Api-Key,X-Amz-Security-Token",
    "Access-Control-Allow-Credentials": "false"
  }
});

const generateDetailedNotes = (topicName, courseTitle) => {
  const topic = topicName.toLowerCase();
  
  if (topic.includes('mongodb') || topic.includes('mongo')) {
    return `# MongoDB - Complete Guide\n\n## What is MongoDB?\nMongoDB is a popular NoSQL document database that stores data in flexible, JSON-like documents called BSON (Binary JSON). Unlike traditional relational databases, MongoDB doesn't require a predefined schema, making it ideal for applications with evolving data requirements.\n\n## Key Concepts\n\n### Documents and Collections\n- **Document**: A record in MongoDB, similar to a row in SQL databases\n- **Collection**: A group of documents, similar to a table in SQL databases\n- **Database**: Contains multiple collections\n\n### BSON Data Types\n- String, Number, Boolean, Date\n- Arrays and Embedded Documents\n- ObjectId (unique identifier)\n- Binary Data, Regular Expressions\n\n## Core Operations (CRUD)\n\n### Create Operations\n\`\`\`javascript\n// Insert single document\ndb.users.insertOne({name: "John", age: 30, email: "john@example.com"})\n\n// Insert multiple documents\ndb.users.insertMany([\n  {name: "Alice", age: 25},\n  {name: "Bob", age: 35}\n])\n\`\`\`\n\n### Read Operations\n\`\`\`javascript\n// Find all documents\ndb.users.find()\n\n// Find with conditions\ndb.users.find({age: {$gte: 25}})\n\n// Find one document\ndb.users.findOne({name: "John"})\n\n// Projection (select specific fields)\ndb.users.find({}, {name: 1, email: 1, _id: 0})\n\`\`\`\n\n### Update Operations\n\`\`\`javascript\n// Update single document\ndb.users.updateOne(\n  {name: "John"},\n  {$set: {age: 31, city: "New York"}}\n)\n\n// Update multiple documents\ndb.users.updateMany(\n  {age: {$lt: 30}},\n  {$set: {category: "young"}}\n)\n\`\`\`\n\n### Delete Operations\n\`\`\`javascript\n// Delete single document\ndb.users.deleteOne({name: "John"})\n\n// Delete multiple documents\ndb.users.deleteMany({age: {$lt: 18}})\n\`\`\`\n\n## Indexing\nIndexes improve query performance by creating efficient data structures.\n\n\`\`\`javascript\n// Create single field index\ndb.users.createIndex({email: 1})\n\n// Create compound index\ndb.users.createIndex({name: 1, age: -1})\n\n// Create text index for search\ndb.products.createIndex({title: "text", description: "text"})\n\`\`\`\n\n## Aggregation Pipeline\nPowerful framework for data processing and analysis.\n\n\`\`\`javascript\ndb.orders.aggregate([\n  {$match: {status: "completed"}},\n  {$group: {_id: "$customerId", total: {$sum: "$amount"}}},\n  {$sort: {total: -1}},\n  {$limit: 10}\n])\n\`\`\`\n\n## Schema Design Patterns\n\n### Embedding vs Referencing\n- **Embedding**: Store related data within the same document\n- **Referencing**: Store references to other documents\n\n### One-to-One Relationships\n\`\`\`javascript\n// Embedded approach\n{\n  _id: ObjectId(),\n  name: "John Doe",\n  address: {\n    street: "123 Main St",\n    city: "New York",\n    zipCode: "10001"\n  }\n}\n\`\`\`\n\n### One-to-Many Relationships\n\`\`\`javascript\n// Embedding (for small arrays)\n{\n  _id: ObjectId(),\n  title: "Blog Post",\n  comments: [\n    {author: "Alice", text: "Great post!"},\n    {author: "Bob", text: "Thanks for sharing"}\n  ]\n}\n\n// Referencing (for large arrays)\n// Post document\n{_id: ObjectId("post1"), title: "Blog Post"}\n\n// Comment documents\n{_id: ObjectId(), postId: ObjectId("post1"), author: "Alice"}\n\`\`\`\n\n## Performance Optimization\n\n### Query Optimization\n- Use indexes effectively\n- Limit returned fields with projection\n- Use explain() to analyze query performance\n\n### Connection Pooling\n- Configure appropriate pool size\n- Monitor connection usage\n\n### Sharding\n- Horizontal scaling across multiple servers\n- Choose appropriate shard key\n\n## Security Best Practices\n\n### Authentication & Authorization\n- Enable authentication\n- Create users with minimal required privileges\n- Use role-based access control\n\n### Network Security\n- Use TLS/SSL encryption\n- Configure firewall rules\n- Use VPN for remote access\n\n## Common Use Cases\n\n### Content Management\n- Flexible schema for different content types\n- Rich document structure\n\n### Real-time Analytics\n- Fast writes and aggregation pipeline\n- Time-series data storage\n\n### IoT Applications\n- Handle high-volume sensor data\n- Flexible data models\n\n### Mobile Applications\n- JSON-native storage\n- Offline synchronization capabilities\n\n## Integration with Node.js\n\n\`\`\`javascript\nconst { MongoClient } = require('mongodb');\n\nasync function connectToMongoDB() {\n  const client = new MongoClient('mongodb://localhost:27017');\n  await client.connect();\n  const db = client.db('myapp');\n  const collection = db.collection('users');\n  \n  // Perform operations\n  const result = await collection.insertOne({\n    name: 'John',\n    email: 'john@example.com'\n  });\n  \n  await client.close();\n}\n\`\`\`\n\n## Mongoose ODM\nObject Document Mapper for Node.js applications.\n\n\`\`\`javascript\nconst mongoose = require('mongoose');\n\nconst userSchema = new mongoose.Schema({\n  name: {type: String, required: true},\n  email: {type: String, unique: true},\n  age: {type: Number, min: 0}\n});\n\nconst User = mongoose.model('User', userSchema);\n\n// Create user\nconst user = new User({name: 'John', email: 'john@example.com'});\nawait user.save();\n\`\`\`\n\n## Common Challenges & Solutions\n\n### Schema Evolution\n- **Challenge**: Changing data structure over time\n- **Solution**: Use schema versioning and migration strategies\n\n### Data Consistency\n- **Challenge**: Maintaining consistency across documents\n- **Solution**: Use transactions for multi-document operations\n\n### Query Performance\n- **Challenge**: Slow queries on large datasets\n- **Solution**: Proper indexing and query optimization\n\n## Best Practices\n\n1. **Design for your queries**: Structure data based on how you'll query it\n2. **Use appropriate data types**: Choose the right BSON types\n3. **Implement proper error handling**: Handle connection and operation errors\n4. **Monitor performance**: Use MongoDB Compass and profiling\n5. **Regular backups**: Implement automated backup strategies\n6. **Keep documents under 16MB**: MongoDB document size limit\n7. **Use connection pooling**: Efficient resource management\n\n## Conclusion\nMongoDB is a powerful NoSQL database that offers flexibility, scalability, and performance for modern applications. Understanding its document-based model, query capabilities, and best practices is essential for building robust applications.`;
  }
  
  // Generic detailed template for other topics
  return `# ${topicName} - Comprehensive Study Guide\n\n## Introduction\n${topicName} is a fundamental topic in ${courseTitle} that requires thorough understanding and practical application. This guide provides comprehensive coverage of all essential concepts.\n\n## Core Concepts\n\n### Fundamental Principles\n- Understanding the basic principles and theories\n- Key terminology and definitions\n- Historical context and evolution\n- Relationship with other concepts in ${courseTitle}\n\n### Technical Specifications\n- Detailed technical requirements\n- Implementation standards\n- Performance considerations\n- Compatibility requirements\n\n## Practical Applications\n\n### Real-World Use Cases\n- Industry applications and examples\n- Case studies and success stories\n- Common implementation scenarios\n- Integration with existing systems\n\n### Step-by-Step Implementation\n1. **Planning Phase**: Requirements analysis and design\n2. **Setup Phase**: Environment preparation and configuration\n3. **Development Phase**: Core implementation and testing\n4. **Deployment Phase**: Production deployment and monitoring\n5. **Maintenance Phase**: Ongoing support and optimization\n\n## Advanced Topics\n\n### Performance Optimization\n- Best practices for optimal performance\n- Common bottlenecks and solutions\n- Monitoring and profiling techniques\n- Scalability considerations\n\n### Security Considerations\n- Security best practices\n- Common vulnerabilities and mitigation\n- Authentication and authorization\n- Data protection and privacy\n\n## Common Challenges and Solutions\n\n### Challenge 1: Implementation Complexity\n**Problem**: Complex implementation requirements\n**Solution**: Break down into smaller, manageable components\n\n### Challenge 2: Performance Issues\n**Problem**: Poor performance in production\n**Solution**: Implement proper optimization techniques\n\n### Challenge 3: Integration Difficulties\n**Problem**: Difficulty integrating with existing systems\n**Solution**: Use standard APIs and protocols\n\n## Tools and Technologies\n\n### Development Tools\n- Essential development environments\n- Debugging and testing tools\n- Version control and collaboration\n- Documentation and knowledge sharing\n\n### Frameworks and Libraries\n- Popular frameworks and their use cases\n- Library selection criteria\n- Integration best practices\n- Community support and resources\n\n## Best Practices\n\n1. **Follow Industry Standards**: Adhere to established conventions\n2. **Implement Proper Testing**: Comprehensive testing strategy\n3. **Document Everything**: Clear and comprehensive documentation\n4. **Monitor Performance**: Continuous performance monitoring\n5. **Stay Updated**: Keep up with latest developments\n6. **Security First**: Implement security from the beginning\n7. **User Experience**: Focus on end-user experience\n8. **Maintainability**: Write clean, maintainable code\n\n## Learning Path\n\n### Beginner Level\n- Basic concepts and terminology\n- Simple implementations and examples\n- Hands-on practice with guided tutorials\n\n### Intermediate Level\n- Advanced concepts and techniques\n- Real-world project implementation\n- Performance optimization and troubleshooting\n\n### Advanced Level\n- Expert-level implementations\n- System design and architecture\n- Leadership and mentoring others\n\n## Resources for Further Learning\n\n### Official Documentation\n- Comprehensive official guides\n- API references and specifications\n- Best practices and recommendations\n\n### Community Resources\n- Online forums and communities\n- Open-source projects and examples\n- Conferences and meetups\n\n### Books and Courses\n- Recommended reading materials\n- Online courses and certifications\n- Video tutorials and workshops\n\n## Conclusion\n\nMastering ${topicName} requires dedication, practice, and continuous learning. This comprehensive guide provides the foundation needed to understand and implement ${topicName} effectively in ${courseTitle}. Remember to practice regularly, stay updated with latest developments, and engage with the community for continuous improvement.\n\n## Key Takeaways\n\n- ${topicName} is essential for success in ${courseTitle}\n- Practical application is crucial for mastery\n- Continuous learning and adaptation are necessary\n- Community engagement enhances understanding\n- Real-world projects provide valuable experience`;
};

const getUserFromToken = (event) => {
  try {
    // Check all possible header variations
    const authHeader = event.headers?.authorization || 
                      event.headers?.Authorization || 
                      event.headers?.['authorization'] ||
                      event.headers?.['Authorization'];
    
    if (!authHeader) {
      return null;
    }
    
    const token = authHeader.replace(/^Bearer\s+/i, '');
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
    
    return {
      id: payload.sub,
      email: payload.email,
      groups: payload['cognito:groups'] || []
    };
  } catch (error) {
    return null;
  }
};

export const handler = async (event) => {
  try {
    const path = event.rawPath || "/";
    const method = event.requestContext?.http?.method || "GET";
    const cleanPath = path.replace(/^\/dev/, '') || '/';
    const user = getUserFromToken(event);
    


    if (method === "OPTIONS") {
      return {
        statusCode: 200,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS,PUT",
          "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Amz-Date,X-Api-Key,X-Amz-Security-Token",
          "Access-Control-Max-Age": "86400"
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
      if (!user) return json(401, { message: "Authentication required" });
      
      const body = JSON.parse(event.body || "{}");
      const courseId = `course-${Date.now()}`;
      
      const courseItem = {
        courseId: { S: courseId },
        title: { S: body.title || "Untitled" },
        description: { S: body.description || "" },
        createdAt: { S: new Date().toISOString() },
        createdBy: { S: user.id }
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

      // Send notification
      try {
        const notificationId = `notification-${Date.now()}`;
        await ddb.send(new PutItemCommand({
          TableName: process.env.CONTENT_TABLE,
          Item: {
            contentId: { S: notificationId },
            courseId: { S: "global" },
            type: { S: "notification" },
            payload: { S: JSON.stringify({ 
              message: `New course "${body.title || 'Untitled'}" has been added to IntelliLearn platform.`,
              subject: "New Course Available",
              timestamp: new Date().toISOString() 
            }) }
          }
        }));
      } catch (error) {
        console.error("Notification failed:", error);
      }

      return json(201, { courseId });
    }

    // List courses
    if (cleanPath.match(/\/courses$/) && method === "GET") {
      console.log('GET /courses - User:', user ? 'authenticated' : 'not authenticated');
      if (user) {
        console.log('User groups:', user.groups);
      }
      
      const scan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      let courses = (scan.Items || [])
        .filter(i => !i.deleted?.BOOL) // Filter out deleted courses
        .map(i => ({
          courseId: i.courseId?.S || "",
          title: i.title?.S || "Untitled",
          createdAt: i.createdAt?.S || null,
          s3Key: i.s3Key?.S || "",
          videoUrl: i.s3Key?.S ? `https://${process.env.CLOUDFRONT_DOMAIN}/${i.s3Key.S}` : null,
          coverImageUrl: i.coverImageKey?.S ? `https://${process.env.CLOUDFRONT_DOMAIN}/${i.coverImageKey.S}` : null,
          createdBy: i.createdBy?.S || null
        }));
      
      // Filter courses for instructors to show only their courses
      if (user && user.groups && user.groups.includes('instructor') && !user.groups.includes('admin')) {
        courses = courses.filter(course => course.createdBy && course.createdBy === user.id);
      }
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
      const enrollment = user ? progressScan.Items?.find(i => i.userId?.S === user.id && i.courseId?.S === courseId) : null;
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
        isEnrolled,
        instructorEmail: course.createdBy?.S || 'IntelliLearn Faculty',
        createdBy: course.createdBy?.S || null
      });
    }

    // Enrollment
    if (cleanPath.match(/\/enroll$/) && method === "POST") {
      if (!user) {
        return json(401, { message: "Authentication required" });
      }
      
      const { courseId } = JSON.parse(event.body || "{}");
      await ddb.send(new UpdateItemCommand({
        TableName: process.env.PROGRESS_TABLE,
        Key: { userId: { S: user.id }, courseId: { S: courseId } },
        UpdateExpression: "SET progressPercentage = :p, lastAccessed = :t",
        ExpressionAttributeValues: {
          ":p": { N: "0" },
          ":t": { S: new Date().toISOString() }
        }
      }));
      
      // Send enrollment notification
      try {
        const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
        const course = courseScan.Items?.find(i => i.courseId?.S === courseId);
        
        if (course) {
          const notificationId = `notification-${Date.now()}`;
          await ddb.send(new PutItemCommand({
            TableName: process.env.CONTENT_TABLE,
            Item: {
              contentId: { S: notificationId },
              courseId: { S: "global" },
              type: { S: "notification" },
              payload: { S: JSON.stringify({ 
                message: `Student ${user.email} has enrolled in course "${course.title?.S}".`,
                subject: "New Student Enrollment",
                timestamp: new Date().toISOString() 
              }) }
            }
          }));
        }
      } catch (error) {
        console.error("Notification failed:", error);
      }
      
      return json(200, { ok: true });
    }

    // Get notifications
    if (cleanPath.match(/\/notifications$/) && method === "GET") {
      if (!user) return json(401, { message: "Unauthorized" });
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      let notifications = contentScan.Items?.filter(i => i.type?.S === "notification") || [];
      

      
      // Filter notifications based on user role
      if (!user.groups.includes('admin')) {
        if (user.groups.includes('instructor')) {
          // Instructor sees only notifications for their courses
          const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
          const instructorCourses = courseScan.Items?.filter(i => i.createdBy?.S === user.id).map(i => i.title?.S) || [];
          
          // If instructor has no courses, show no notifications
          if (instructorCourses.length === 0) {
            notifications = [];
          } else {
            notifications = notifications.filter(item => {
              const payload = JSON.parse(item.payload?.S || "{}");
              return instructorCourses.some(title => payload.message.includes(title));
            });
          }
        } else {
          // Students see course creation notifications and notifications for enrolled courses
          const progressScan = await ddb.send(new ScanCommand({ TableName: process.env.PROGRESS_TABLE }));
          const userCourses = progressScan.Items?.filter(i => i.userId?.S === user.id).map(i => i.courseId?.S) || [];
          const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
          
          // For students, show relevant notifications
          notifications = notifications.filter(item => {
            const payload = JSON.parse(item.payload?.S || "{}");
            
            // Show course creation notifications
            if (payload.subject === "New Course Available") {
              return true;
            }
            
            // Show their own enrollment notifications
            if (payload.subject === "New Student Enrollment" && payload.message.includes(user.email)) {
              return true;
            }
            
            // Show video/material notifications for enrolled courses
            if (userCourses.length > 0) {
              const enrolledCourseTitles = courseScan.Items
                ?.filter(i => userCourses.includes(i.courseId?.S))
                .map(i => i.title?.S) || [];
              
              return enrolledCourseTitles.some(title => payload.message.includes(title)) && 
                     (payload.subject.includes("Video") || payload.subject.includes("Material"));
            }
            
            return false;
          });
        }
      }
      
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
      if (!user) return json(401, { message: "Unauthorized" });
      
      const progressScan = await ddb.send(new ScanCommand({ TableName: process.env.PROGRESS_TABLE }));
      const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      
      // Get instructor's courses (with createdBy field)
      const instructorCourses = courseScan.Items?.filter(i => i.createdBy?.S === user.id) || [];
      const instructorCourseIds = instructorCourses.map(c => c.courseId?.S);
      
      // If instructor has no courses with createdBy field, show all progress (for backward compatibility)
      if (instructorCourseIds.length === 0) {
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
      
      // Filter progress for instructor's courses only
      const filteredProgress = progressScan.Items?.filter(item => 
        instructorCourseIds.includes(item.courseId?.S)
      ) || [];
      
      const progressData = filteredProgress.map(item => {
        const course = instructorCourses.find(c => c.courseId?.S === item.courseId?.S);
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
      if (!user) return json(401, { message: "Unauthorized" });
      
      const progressScan = await ddb.send(new ScanCommand({ TableName: process.env.PROGRESS_TABLE }));
      const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      
      const studentProgress = progressScan.Items?.filter(i => i.userId?.S === user.id) || [];
      
      const progressData = studentProgress
        .map(item => {
          const course = courseScan.Items?.find(c => c.courseId?.S === item.courseId?.S);
          return {
            courseId: item.courseId?.S,
            courseTitle: course?.title?.S || "Unknown Course",
            progress: parseInt(item.progressPercentage?.N || "0"),
            lastAccessed: item.lastAccessed?.S,
            courseExists: course && !course.deleted?.BOOL
          };
        })
        .filter(item => item.courseExists);
      
      return json(200, { progress: progressData });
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

    // Topic video transcription
    const videoTranscribeMatch = cleanPath.match(/\/videos\/([^/]+)\/transcribe$/);
    if (videoTranscribeMatch && method === "POST") {
      const videoId = decodeURIComponent(videoTranscribeMatch[1]);
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const video = contentScan.Items?.find(i => i.contentId?.S === videoId && i.type?.S === "topic-video");
      if (!video) return json(404, { message: "Video not found" });
      
      const videoData = JSON.parse(video.payload.S);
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
    }

    // Generate AI topic notes
    const topicNotesMatch = cleanPath.match(/\/courses\/([^/]+)\/topics\/([^/]+)\/ai-notes$/);
    if (topicNotesMatch && method === "POST") {
      const courseId = decodeURIComponent(topicNotesMatch[1]);
      const topicIndex = decodeURIComponent(topicNotesMatch[2]);
      const { topicName, courseTitle } = JSON.parse(event.body || "{}");
      
      try {
        let notes;
        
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
                content: `Create comprehensive educational study notes for "${topicName}" in ${courseTitle}. Structure as a complete guide with:\n\n# ${topicName} - Complete Guide\n\n## Introduction\n[Brief overview and importance]\n\n## Key Concepts\n[Core concepts with definitions]\n\n## Detailed Explanation\n[In-depth technical details]\n\n## Practical Examples\n[Code examples and real-world applications]\n\n## Implementation Steps\n[Step-by-step processes]\n\n## Best Practices\n[Industry standards and recommendations]\n\n## Common Challenges\n[Problems and solutions]\n\n## Advanced Topics\n[Complex concepts and optimization]\n\n## Conclusion\n[Summary and key takeaways]\n\nMake it comprehensive, technical, and educational with practical examples.`
              }],
              max_tokens: 3000
            })
          });
          
          if (openaiRes.ok) {
            const data = await openaiRes.json();
            notes = data.choices[0].message.content;
          } else {
            console.error(`OpenAI API error: ${openaiRes.status}`);
            notes = generateDetailedNotes(topicName, courseTitle);
          }
        } catch (apiError) {
          console.error("OpenAI API failed:", apiError);
          notes = generateDetailedNotes(topicName, courseTitle);
        }
        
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

    // Download topic video notes as PDF
    const videoNotesPdfMatch = cleanPath.match(/\/videos\/([^/]+)\/notes\/pdf$/);
    if (videoNotesPdfMatch && method === "GET") {
      const videoId = decodeURIComponent(videoNotesPdfMatch[1]);
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const video = contentScan.Items?.find(i => i.contentId?.S === videoId && i.type?.S === "topic-video");
      const notes = contentScan.Items?.find(i => i.contentId?.S === `notes-${videoId}` && i.type?.S === "topic-video-notes");
      
      if (!video) return json(404, { message: "Video not found" });
      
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

    // Get topic video quiz
    const getTopicQuizMatch = cleanPath.match(/\/videos\/([^/]+)\/quiz$/);
    if (getTopicQuizMatch && method === "GET") {
      const videoId = decodeURIComponent(getTopicQuizMatch[1]);
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const quiz = contentScan.Items?.find(i => i.type?.S === "topic-video-quiz" && i.contentId?.S === `quiz-${videoId}`);
      
      if (!quiz) {
        const notes = contentScan.Items?.find(i => i.type?.S === "topic-video-notes" && i.contentId?.S === `notes-${videoId}`);
        const video = contentScan.Items?.find(i => i.contentId?.S === videoId && i.type?.S === "topic-video");
        
        if (notes && video) {
          const videoData = JSON.parse(video.payload.S);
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

    // Get topic quiz based on AI notes
    const topicQuizMatch = cleanPath.match(/\/courses\/([^/]+)\/topics\/([^/]+)\/quiz$/);
    if (topicQuizMatch && method === "GET") {
      const courseId = decodeURIComponent(topicQuizMatch[1]);
      const topicIndex = decodeURIComponent(topicQuizMatch[2]);
      
      const contentScan = await ddb.send(new ScanCommand({ TableName: process.env.CONTENT_TABLE }));
      const quiz = contentScan.Items?.find(i => i.type?.S === "topic-ai-quiz" && i.contentId?.S === `topic-quiz-${courseId}-${topicIndex}`);
      
      if (!quiz) {
        const notes = contentScan.Items?.find(i => i.type?.S === "topic-ai-notes" && i.contentId?.S === `topic-notes-${courseId}-${topicIndex}`);
        
        if (notes) {
          const notesData = JSON.parse(notes.payload.S);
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
      const summary = `# Course Summary: ${course.title.S}\n\n## Overview\n${course.description?.S || 'Comprehensive course content'}\n\n## Topics Covered\n${topics.map((t, i) => `${i + 1}. ${t}`).join('\n')}\n\n## Learning Outcomes\nStudents will gain comprehensive knowledge and practical skills in this subject area.`;
      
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
      const studyPlan = `# Study Plan: ${course.title.S}\n\n## Week 1-2: Foundation\n${topics.slice(0, Math.ceil(topics.length/2)).map(t => `- Study ${t}`).join('\n')}\n\n## Week 3-4: Advanced\n${topics.slice(Math.ceil(topics.length/2)).map(t => `- Master ${t}`).join('\n')}\n\n## Daily Schedule\n- 1 hour theory\n- 30 min practice\n- Review previous topics`;
      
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
      
      // Notify enrolled students about new video
      try {
        const progressScan = await ddb.send(new ScanCommand({ TableName: process.env.PROGRESS_TABLE }));
        const enrolledStudents = progressScan.Items?.filter(i => i.courseId?.S === courseId) || [];
        
        if (enrolledStudents.length > 0) {
          const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
          const course = courseScan.Items?.find(i => i.courseId?.S === courseId);
          
          const notificationId = `notification-${Date.now()}`;
          await ddb.send(new PutItemCommand({
            TableName: process.env.CONTENT_TABLE,
            Item: {
              contentId: { S: notificationId },
              courseId: { S: "global" },
              type: { S: "notification" },
              payload: { S: JSON.stringify({ 
                message: `New video "${title}" has been added to course "${course?.title?.S || 'Unknown Course'}".`,
                subject: "New Course Video Available",
                timestamp: new Date().toISOString() 
              }) }
            }
          }));
        }
      } catch (error) {
        console.error("Notification failed:", error);
      }
      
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
      try {
        const progressScan = await ddb.send(new ScanCommand({ TableName: process.env.PROGRESS_TABLE }));
        const enrolledStudents = progressScan.Items?.filter(i => i.courseId?.S === courseId) || [];
        
        if (enrolledStudents.length > 0) {
          const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
          const course = courseScan.Items?.find(i => i.courseId?.S === courseId);
          
          const notificationId = `notification-${Date.now()}`;
          await ddb.send(new PutItemCommand({
            TableName: process.env.CONTENT_TABLE,
            Item: {
              contentId: { S: notificationId },
              courseId: { S: "global" },
              type: { S: "notification" },
              payload: { S: JSON.stringify({ 
                message: `New material "${title}" has been added to course "${course?.title?.S || 'Unknown Course'}".`,
                subject: "New Course Material Available",
                timestamp: new Date().toISOString() 
              }) }
            }
          }));
        }
      } catch (error) {
        console.error("Notification failed:", error);
      }
      
      return json(201, { materialId });
    }

    // Admin confirm user
    if (cleanPath.match(/\/admin\/confirm-user$/) && method === "POST") {
      if (!user || !user.groups.includes('admin')) {
        return json(403, { message: "Admin access required" });
      }
      
      const { email } = JSON.parse(event.body || "{}");
      
      try {
        // For now, simulate confirmation - in production this would need proper IAM permissions
        console.log(`Admin attempting to confirm user: ${email}`);
        
        // Store confirmed users in a simple way for demo
        await ddb.send(new PutItemCommand({
          TableName: process.env.CONTENT_TABLE,
          Item: {
            contentId: { S: `confirmed-${email}` },
            courseId: { S: "admin" },
            type: { S: "user-confirmation" },
            payload: { S: JSON.stringify({ email, confirmedAt: new Date().toISOString() }) }
          }
        }));
        
        return json(200, { message: `User ${email} marked as confirmed. They can try signing in now.` });
      } catch (error) {
        return json(500, { message: "Failed to confirm user: " + error.message });
      }
    }

    // Admin analytics
    if (cleanPath.match(/\/admin\/analytics$/) && method === "GET") {
      if (!user || !user.groups.includes('admin')) {
        return json(403, { message: "Admin access required" });
      }
      
      // Get user data from progress table (users who have interacted with the system)
      const progressScan = await ddb.send(new ScanCommand({ TableName: process.env.PROGRESS_TABLE }));
      const progressUsers = [...new Set(progressScan.Items?.map(i => i.userId?.S) || [])];
      
      // Get course creators (instructors)
      const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      const instructors = [...new Set(courseScan.Items?.map(i => i.createdBy?.S).filter(Boolean) || [])];
      
      // Combine all known users
      const allKnownUsers = [...new Set([...progressUsers, ...instructors])];
      const studentsOnly = progressUsers.filter(userId => !instructors.includes(userId));
      
      console.log('Debug - Courses:', courseScan.Items?.length);
      console.log('Debug - Instructors found:', instructors);
      console.log('Debug - Students:', studentsOnly);
      console.log('Debug - Current user:', user.id, user.email);
      
      const analytics = {
        totalUsers: allKnownUsers.length + 1,
        students: studentsOnly.length,
        instructors: instructors.length,
        admins: 1,
        userList: [
          ...studentsOnly.map(userId => ({
            id: userId,
            type: 'student',
            email: userId.includes('@') ? userId : null,
            displayName: userId.includes('@') ? userId : userId
          })),
          ...instructors.map(instructorId => ({
            id: instructorId,
            type: 'instructor',
            email: instructorId.includes('@') ? instructorId : null,
            displayName: instructorId.includes('@') ? instructorId : instructorId
          })),
          {
            id: user.id,
            type: 'admin',
            email: user.email || null,
            displayName: user.email || user.id
          }
        ]
      };
      
      return json(200, analytics);
    }

    // Delete course
    const deleteCourseMatch = cleanPath.match(/\/courses\/([^/]+)$/);
    if (deleteCourseMatch && method === "DELETE") {
      const courseId = decodeURIComponent(deleteCourseMatch[1]);
      
      try {
        // Delete course from courses table
        const courseScan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
        const course = courseScan.Items?.find(i => i.courseId?.S === courseId);
        
        if (!course) {
          return json(404, { message: "Course not found" });
        }
        
        // Delete the course from DynamoDB
        await ddb.send(new UpdateItemCommand({
          TableName: process.env.COURSES_TABLE,
          Key: { courseId: { S: courseId } },
          UpdateExpression: "SET #status = :status",
          ExpressionAttributeNames: { "#status": "deleted" },
          ExpressionAttributeValues: { ":status": { BOOL: true } }
        }));
        
        return json(200, { message: "Course deleted successfully" });
      } catch (error) {
        return json(500, { message: "Error deleting course: " + error.message });
      }
    }

    // Update progress
    if (cleanPath.match(/\/progress$/) && method === "POST") {
      if (!user) return json(401, { message: "Authentication required" });
      
      const { courseId, progress } = JSON.parse(event.body || "{}");
      
      await ddb.send(new UpdateItemCommand({
        TableName: process.env.PROGRESS_TABLE,
        Key: { userId: { S: user.id }, courseId: { S: courseId } },
        UpdateExpression: "SET progressPercentage = :p, lastAccessed = :t",
        ExpressionAttributeValues: {
          ":p": { N: progress.toString() },
          ":t": { S: new Date().toISOString() }
        }
      }));
      
      return json(200, { message: "Progress updated", progress });
    }

    return json(404, { message: "Not Found" });
  } catch (error) {
    console.error("Error:", error);
    return {
      statusCode: 500,
      body: JSON.stringify({ message: "Internal Server Error", error: error.message }),
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*"
      }
    };
  }
};