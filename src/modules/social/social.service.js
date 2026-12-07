const db = require('../../config/database');
const { uploadFile, deleteFile } = require('../../config/storage');
const { compressImage, generateThumbnail } = require('../../middleware/upload');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const POSTS_DIR = path.join(__dirname, '../../../public/uploads/posts');

function ensurePostsDir() {
  if (!fs.existsSync(POSTS_DIR)) {
    fs.mkdirSync(POSTS_DIR, { recursive: true });
  }
}

function saveMediaLocal(buffer, originalname) {
  ensurePostsDir();
  const ext = path.extname(originalname) || '.jpg';
  const filename = crypto.randomUUID() + ext;
  const filepath = path.join(POSTS_DIR, filename);
  fs.writeFileSync(filepath, buffer);
  return '/uploads/posts/' + filename;
}

exports.getTimeline = async (chapterId, { page = 1, limit = 15 }) => {
  const offset = (page - 1) * limit;

  const countRes = await db.query('SELECT COUNT(*) FROM posts WHERE chapter_id = $1', [chapterId]);
  const total = parseInt(countRes.rows[0].count);

  const { rows: posts } = await db.query(
    `SELECT p.*, m.full_name, m.nickname, m.avatar_url, r.name as role_name, r.level as author_role_level,
       (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) as likes_count,
       (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comments_count
     FROM posts p
     JOIN members m ON p.author_id = m.id
     LEFT JOIN roles r ON m.role_id = r.id
     WHERE p.chapter_id = $1
     ORDER BY p.is_pinned DESC, p.created_at DESC
     LIMIT $2 OFFSET $3`,
    [chapterId, limit, offset]
  );

  return { posts, total, page, totalPages: Math.ceil(total / limit), hasMore: offset + limit < total };
};

exports.getPostById = async (id) => {
  const { rows } = await db.query(
    `SELECT p.*, m.full_name, m.nickname, m.avatar_url, r.name as role_name,
       (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) as likes_count
     FROM posts p
     JOIN members m ON p.author_id = m.id
     LEFT JOIN roles r ON m.role_id = r.id
     WHERE p.id = $1`,
    [id]
  );
  return rows[0] || null;
};

exports.getComments = async (postId) => {
  const { rows } = await db.query(
    `SELECT c.*, m.full_name, m.nickname, m.avatar_url
     FROM comments c
     JOIN members m ON c.author_id = m.id
     WHERE c.post_id = $1
     ORDER BY c.created_at ASC`,
    [postId]
  );
  return rows;
};

exports.createPost = async (chapterId, memberId, content, type, mediaFiles) => {
  let mediaUrls = [];

  if (mediaFiles && mediaFiles.length > 0) {
    for (const file of mediaFiles) {
      const isVideo = file.mimetype.startsWith('video/');
      const folder = isVideo ? 'posts/videos' : 'posts/photos';

      let buffer = file.buffer;
      if (!isVideo) {
        buffer = await compressImage(buffer);
      }

      try {
        const result = await uploadFile(buffer, file.originalname, folder, file.mimetype);
        const fileUrl = typeof result === 'object' ? result.url : result;
        mediaUrls.push({ url: fileUrl, type: isVideo ? 'video' : 'photo', mime: file.mimetype });
      } catch (err) {
        // R2 not configured — save locally as fallback
        if (!isVideo) {
          const localUrl = saveMediaLocal(buffer, file.originalname);
          mediaUrls.push({ url: localUrl, type: 'photo', mime: file.mimetype });
        } else {
          console.warn('[SOCIAL] Upload de video ignorado (R2 nao configurado):', err.message);
        }
      }
    }
  }

  const postType = mediaUrls.some(m => m.type === 'video') ? 'video'
    : mediaUrls.length > 0 ? 'foto' : 'texto';

  const { rows } = await db.query(
    `INSERT INTO posts (chapter_id, author_id, content, type, media_url)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [chapterId, memberId, content, postType, JSON.stringify(mediaUrls)]
  );

  return rows[0];
};

exports.toggleLike = async (postId, memberId) => {
  const existing = await db.query(
    'SELECT id FROM post_likes WHERE post_id = $1 AND member_id = $2',
    [postId, memberId]
  );

  if (existing.rows.length > 0) {
    await db.query('DELETE FROM post_likes WHERE post_id = $1 AND member_id = $2', [postId, memberId]);
    return false; // unliked
  } else {
    await db.query('INSERT INTO post_likes (post_id, member_id) VALUES ($1, $2)', [postId, memberId]);
    return true; // liked
  }
};

exports.hasLiked = async (postId, memberId) => {
  const { rows } = await db.query(
    'SELECT id FROM post_likes WHERE post_id = $1 AND member_id = $2',
    [postId, memberId]
  );
  return rows.length > 0;
};

exports.addComment = async (postId, memberId, content) => {
  const { rows } = await db.query(
    'INSERT INTO comments (post_id, author_id, content) VALUES ($1, $2, $3) RETURNING *',
    [postId, memberId, content]
  );
  return rows[0];
};

exports.getCommentById = async (id) => {
  const { rows } = await db.query('SELECT * FROM comments WHERE id = $1', [id]);
  return rows[0] || null;
};

exports.deleteComment = async (id) => {
  await db.query('DELETE FROM comments WHERE id = $1', [id]);
};

exports.togglePin = async (postId) => {
  const { rows } = await db.query(
    'UPDATE posts SET is_pinned = NOT is_pinned WHERE id = $1 RETURNING *',
    [postId]
  );
  return rows[0];
};

exports.deletePost = async (id) => {
  const post = await exports.getPostById(id);
  if (!post) return;

  // Delete media from R2
  if (post.media_url) {
    const urls = typeof post.media_url === 'string' ? JSON.parse(post.media_url) : post.media_url;
    for (const media of urls) {
      try { await deleteFile(media.url); } catch (e) { /* ignore */ }
    }
  }

  await db.query('DELETE FROM comments WHERE post_id = $1', [id]);
  await db.query('DELETE FROM post_likes WHERE post_id = $1', [id]);
  await db.query('DELETE FROM posts WHERE id = $1', [id]);
};
