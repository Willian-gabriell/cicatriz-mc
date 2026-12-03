const multer = require('multer');
const sharp = require('sharp');
const path = require('path');
const { upload: uploadConfig } = require('../config/app');

// Armazenamento em memoria para processar antes de enviar ao R2
const storage = multer.memoryStorage();

// Filtro de tipos de arquivo
function fileFilter(allowedTypes) {
  return (req, file, cb) => {
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`Tipo de arquivo nao permitido: ${file.mimetype}`), false);
    }
  };
}

// Upload de imagem (com compressao)
const uploadImage = multer({
  storage,
  limits: { fileSize: uploadConfig.maxPhotoSizeMB * 1024 * 1024 },
  fileFilter: fileFilter(uploadConfig.allowedImageTypes),
});

// Upload de video
const uploadVideo = multer({
  storage,
  limits: { fileSize: uploadConfig.maxVideoSizeMB * 1024 * 1024 },
  fileFilter: fileFilter(uploadConfig.allowedVideoTypes),
});

// Upload generico (imagem ou video)
const uploadMedia = multer({
  storage,
  limits: { fileSize: uploadConfig.maxVideoSizeMB * 1024 * 1024 },
  fileFilter: fileFilter([...uploadConfig.allowedImageTypes, ...uploadConfig.allowedVideoTypes]),
});

// Upload de documento (PDF, imagem)
const uploadDocument = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: fileFilter([
    'image/jpeg', 'image/png', 'image/webp',
    'application/pdf',
  ]),
});

// Comprimir imagem antes de salvar
async function compressImage(buffer, options = {}) {
  const {
    maxWidth = 1920,
    maxHeight = 1080,
    quality = uploadConfig.photoCompressQuality,
    format = 'jpeg',
  } = options;

  try {
    let pipeline = sharp(buffer)
      .resize(maxWidth, maxHeight, { fit: 'inside', withoutEnlargement: true });

    if (format === 'jpeg' || format === 'jpg') {
      pipeline = pipeline.jpeg({ quality, mozjpeg: true });
    } else if (format === 'webp') {
      pipeline = pipeline.webp({ quality });
    } else if (format === 'png') {
      pipeline = pipeline.png({ quality });
    }

    return await pipeline.toBuffer();
  } catch (error) {
    console.error('[UPLOAD] Erro ao comprimir imagem:', error.message);
    return buffer;
  }
}

// Gerar thumbnail
async function generateThumbnail(buffer) {
  try {
    return await sharp(buffer)
      .resize(400, 400, { fit: 'cover' })
      .jpeg({ quality: 70, mozjpeg: true })
      .toBuffer();
  } catch (error) {
    console.error('[UPLOAD] Erro ao gerar thumbnail:', error.message);
    return null;
  }
}

// Middleware de erro do multer
function handleUploadError(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Arquivo muito grande' });
    }
    return res.status(400).json({ error: err.message });
  }
  if (err) {
    return res.status(400).json({ error: err.message });
  }
  next();
}

module.exports = {
  uploadImage,
  uploadVideo,
  uploadMedia,
  uploadDocument,
  compressImage,
  generateThumbnail,
  handleUploadError,
};
