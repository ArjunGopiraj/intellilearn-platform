import { DynamoDBClient, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { OpenAI } from "openai";
import { Readable } from "stream";

const ddb = new DynamoDBClient({});
const s3 = new S3Client({});
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const CONTENT_TABLE = process.env.CONTENT_TABLE;
const ASSETS_BUCKET = process.env.ASSETS_BUCKET;

// helper: convert S3 stream to buffer
async function streamToBuffer(stream) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on("data", (chunk) => chunks.push(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

function bufferToStream(buffer) {
  return Readable.from(buffer);
}

export const handler = async (event) => {
  console.log("Whisper processor event:", JSON.stringify(event, null, 2));

  try {
    const record = event.Records?.[0];
    if (!record) return { statusCode: 400, body: "Invalid event" };

    const bucket = record.s3.bucket.name;
    const key = decodeURIComponent(record.s3.object.key.replace(/\+/g, " "));
    console.log("Processing file:", bucket, key);

    // courseId from filename
    const parts = key.split("/");
    const filename = parts[parts.length - 1];
    const courseId = filename.split(".")[0];

    // 1. Fetch from S3
    const obj = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const buffer = await streamToBuffer(obj.Body);

    // 2. Whisper transcription
    const transcription = await openai.audio.transcriptions.create({
      file: bufferToStream(buffer),
      filename, // required when using streams
      model: "whisper-1"
    });

    const text = transcription.text || "";
    console.log("✅ Whisper transcript:", text.substring(0, 200) + "...");

    // 3. Generate Notes
    const notesResp = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "You are an assistant that summarizes transcripts into study notes." },
        { role: "user", content: `Transcript:\n${text}\n\nGenerate concise study notes.` }
      ]
    });
    const notesText = notesResp.choices[0].message.content;

    // 4. Generate Quiz
    const quizResp = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "You are an assistant that creates quizzes from transcripts." },
        { role: "user", content: `Transcript:\n${text}\n\nGenerate 5 quiz questions with answers in JSON format like {"quizzes":[{"question":"...","answer":"..."}]}` }
      ]
    });

    let quizzes = [];
    try {
      quizzes = JSON.parse(quizResp.choices[0].message.content).quizzes || [];
    } catch {
      quizzes = [{ question: "What is the topic of this lecture?", answer: notesText.split(".")[0] }];
    }

    // 5. Store Notes
    await ddb.send(new PutItemCommand({
      TableName: CONTENT_TABLE,
      Item: {
        contentId: { S: `notes-${courseId}-${Date.now()}` },
        courseId: { S: courseId },
        type: { S: "notes" },
        payload: { S: JSON.stringify({ notes: notesText }) }
      }
    }));

    // 6. Store Quiz
    await ddb.send(new PutItemCommand({
      TableName: CONTENT_TABLE,
      Item: {
        contentId: { S: `quiz-${courseId}-${Date.now()}` },
        courseId: { S: courseId },
        type: { S: "quiz" },
        payload: { S: JSON.stringify({ quizzes }) }
      }
    }));

    console.log("✅ Notes & Quiz stored for course:", courseId);
    return { statusCode: 200 };
  } catch (err) {
    console.error("❌ Error in Whisper processor:", err);
    return { statusCode: 500, body: err.message };
  }
};
