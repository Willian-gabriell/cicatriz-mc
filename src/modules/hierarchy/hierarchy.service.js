const { query } = require('../../config/database');

async function getHierarchyData() {
  // Get all roles ordered by level
  const rolesResult = await query(`
    SELECT r.*,
      (SELECT COUNT(*) FROM members m WHERE m.role_id = r.id AND m.is_active = true) as member_count
    FROM roles r
    ORDER BY r.level ASC, r.name ASC
  `);

  // Get active members with roles
  const membersResult = await query(`
    SELECT m.id, m.full_name, m.nickname, m.avatar_url, m.status,
      r.name as role_name, r.slug as role_slug, r.level as role_level,
      c.name as chapter_name
    FROM members m
    JOIN roles r ON m.role_id = r.id
    LEFT JOIN chapters c ON m.chapter_id = c.id
    WHERE m.is_active = true
    ORDER BY r.level ASC, m.full_name ASC
  `);

  // Get chapters
  const chaptersResult = await query(`
    SELECT c.*,
      (SELECT COUNT(*) FROM members m WHERE m.chapter_id = c.id AND m.is_active = true) as member_count
    FROM chapters c
    ORDER BY c.level ASC
  `);

  return {
    roles: rolesResult.rows,
    members: membersResult.rows,
    chapters: chaptersResult.rows
  };
}

module.exports = { getHierarchyData };
