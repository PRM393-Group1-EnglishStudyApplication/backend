import 'dotenv/config';
import {
  GetBucketPolicyCommand,
  PutBucketPolicyCommand,
  PutPublicAccessBlockCommand,
  S3Client,
} from '@aws-sdk/client-s3';

const region = process.env.AWS_REGION || 'ap-southeast-1';
const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
const bucket = process.env.AWS_S3_BUCKET;

if (!accessKeyId || !secretAccessKey || !bucket) {
  throw new Error('AWS credentials and AWS_S3_BUCKET are required.');
}

const client = new S3Client({ region, credentials: { accessKeyId, secretAccessKey } });
let policy = { Version: '2012-10-17', Statement: [] };

try {
  const response = await client.send(new GetBucketPolicyCommand({ Bucket: bucket }));
  if (response.Policy) policy = JSON.parse(decodeURIComponent(response.Policy));
} catch (error) {
  if (error?.name !== 'NoSuchBucketPolicy') throw error;
}

const statement = {
  Sid: 'AllowPublicReadCurriculumV2',
  Effect: 'Allow',
  Principal: '*',
  Action: 's3:GetObject',
  Resource: `arn:aws:s3:::${bucket}/curriculum/v2/*`,
};

policy.Statement = [
  ...(Array.isArray(policy.Statement) ? policy.Statement : [policy.Statement]).filter(
    (item) => item?.Sid !== statement.Sid
  ),
  statement,
];

await client.send(new PutPublicAccessBlockCommand({
  Bucket: bucket,
  PublicAccessBlockConfiguration: {
    BlockPublicAcls: true,
    IgnorePublicAcls: true,
    BlockPublicPolicy: false,
    RestrictPublicBuckets: false,
  },
}));

await client.send(new PutBucketPolicyCommand({
  Bucket: bucket,
  Policy: JSON.stringify(policy),
}));

console.log('Enabled public read access only for s3://<bucket>/curriculum/v2/*; public ACLs remain blocked.');
