const path = require('path');
const { v4: uuidv4 } = require('uuid');

let s3Client = null;
let PutObjectCommand, DeleteObjectCommand, GetObjectCommand, getSignedUrl;

try {
  const s3 = require('@aws-sdk/client-s3');
  const presigner = require('@aws-sdk/s3-request-presigner');
  PutObjectCommand = s3.PutObjectCommand;
  DeleteObjectCommand = s3.DeleteObjectCommand;
  GetObjectCommand = s3.GetObjectCommand;
  getSignedUrl = presigner.getSignedUrl;

  if (process.env.R2_ACCOUNT_ID) {
    s3Client = new s3.S3Client({
      region: 'auto',
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
    });
    console.log('[STORAGE] Cloudflare R2 configurado');
  } else {
    console.log('[STORAGE] R2 nao configurado, uploads desabilitados');
  }
} catch (err) {
  console.log('[STORAGE] @aws-sdk nao disponivel, uploads desabilitados');
}

const BUCKET = process.env.R2_BUCKET_NAME || 'cicatriz-mc-media';

const FOLDERS = {
  avatar: 'avatars',
  post_photo: 'posts/photos',
  post_video: 'posts/videos',
  event_photo: 'events/photos',
  expense_receipt: 'financial/receipts',
  document: 'documents',
  club_logo: 'club/logos',
};

async function uploadFile(buffer, originalName, folder = 'general') {
  if (!s3Client) {
    throw new Error('Storage nao configurado. Configure o Cloudflare R2.');
  }
  const ext = path.extname(originalName).toLowerCase();
  const key = `${FOLDERS[folder] || folder}/${uuidv4()}${ext}`;

  await s3Client.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: buffer,
      ContentType: getMimeType(ext),
    })
  );

  const publicUrl = process.env.R2_PUBLIC_URL
    ? `${process.env.R2_PUBLIC_URL}/${key}`
    : key;

  return { key, url: publicUrl };
}

async function deleteFile(key) {
  if (!s3Client) {
    throw new Error('Storage nao configurado.');
  }
  await s3Client.send(
    new DeleteObjectCommand({
      Bucket: BUCKET,
      Key: key,
    })
  );
}

async function getPresignedUrl(key, expiresIn = 3600) {
  if (!s3Client) {
    throw new Error('Storage nao configurado.');
  }
  const command = new GetObjectCommand({
    Bucket: BUCKET,
    Key: key,
  });
  return getSignedUrl(s3Client, command, { expiresIn });
}

function getMimeType(ext) {
  const mimes = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.mp4': 'video/mp4',
    '.mov': 'video/quicktime',
    '.avi': 'video/x-msvideo',
    '.pdf': 'application/pdf',
  };
  return mimes[ext] || 'application/octet-stream';
}

module.exports = { uploadFile, deleteFile, getPresignedUrl, s3Client, BUCKET };
