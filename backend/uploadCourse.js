import fetch from "node-fetch";
import fs from "fs";
import path from "path";

// 🔑 Replace with your deployed API base URL
const API_BASE = "https://pn9sx70t05.execute-api.ap-south-1.amazonaws.com/dev";

// Put a video named "sample-video.mp4" in the same folder as this script
const localFilePath = path.join(process.cwd(), "sample-video.mp4");

// Always prefix with "uploads/"
const s3Key = "uploads/sample-video.mp4";

async function uploadCourse() {
  try {
    console.log("Step 1: Requesting presigned URL...");
    const presignRes = await fetch(`${API_BASE}/get-presigned-url`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: s3Key }),
    });

    const { url } = await presignRes.json();
    if (!url) throw new Error("Failed to get presigned URL");
    console.log("✅ Got presigned URL");

    console.log("Step 2: Uploading video to S3...");
    const fileData = fs.readFileSync(localFilePath);
    const uploadRes = await fetch(url, {
      method: "PUT",
      body: fileData,
      headers: { "Content-Type": "video/mp4" },
    });

    if (!uploadRes.ok) throw new Error("Upload failed");
    console.log("✅ Video uploaded to S3:", s3Key);

    console.log("Step 3: Registering course in DynamoDB...");
    const courseRes = await fetch(`${API_BASE}/courses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "My First Uploaded Course",
        s3Key: s3Key, // 👈 must include uploads/ prefix
      }),
    });

    const result = await courseRes.json();
    console.log("✅ Course registered:", result);
  } catch (err) {
    console.error("❌ Error:", err.message);
  }
}

uploadCourse();
