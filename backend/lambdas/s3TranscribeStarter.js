const REGION = process.env.AWS_REGION || "ap-south-1";

const s3 = new S3Client({ region: REGION });
const ddb = new DynamoDBClient({ region: REGION });
const transcribe = new TranscribeClient({ region: REGION });