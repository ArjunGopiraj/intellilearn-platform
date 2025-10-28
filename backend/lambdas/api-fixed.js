import { DynamoDBClient, PutItemCommand, ScanCommand, UpdateItemCommand, DeleteItemCommand } from "@aws-sdk/client-dynamodb";

const ddb = new DynamoDBClient({ region: process.env.AWS_REGION || "ap-south-1" });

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

    // List courses
    if (cleanPath.match(/\/courses$/) && method === "GET") {
      const scan = await ddb.send(new ScanCommand({ TableName: process.env.COURSES_TABLE }));
      const courses = (scan.Items || []).map(i => ({
        courseId: i.courseId?.S || "",
        title: i.title?.S || "Untitled",
        createdAt: i.createdAt?.S || null,
        coverImageUrl: i.coverImageKey?.S ? `https://${process.env.CLOUDFRONT_DOMAIN}/${i.coverImageKey.S}` : null
      }));
      return json(200, { courses });
    }

    return json(200, { message: "API is working", path: cleanPath, method });
  } catch (e) {
    console.error("Handler error:", e);
    return json(500, { message: e.message || "Internal Server Error" });
  }
};