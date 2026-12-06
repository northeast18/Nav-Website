-- 安全加固迁移脚本：支持任意分类细粒度公开/私密控制并修复历史数据不一致

-- 1. 创建分类元数据表（记录任意分类的公开/私密属性）
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  user_id INTEGER,              -- NULL 表示全局分类，非 NULL 表示用户私有分类
  is_public INTEGER DEFAULT 1,  -- 1: 公共可见, 0: 仅登录可见（私密分类）
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_categories_name ON categories(name);
CREATE INDEX IF NOT EXISTS idx_categories_is_public ON categories(is_public);
CREATE INDEX IF NOT EXISTS idx_categories_user_id ON categories(user_id);

-- 2. 修复历史私密分类卡片的 is_public 标记，避免访客接口泄露
UPDATE websites
SET is_public = 0
WHERE category IN ('私密', '我的服务')
  AND is_public = 1;

