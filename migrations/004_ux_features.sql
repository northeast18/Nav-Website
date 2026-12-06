-- 功能体验升级迁移脚本：支持服务端持久化排序

ALTER TABLE websites ADD COLUMN sort_order INTEGER DEFAULT 0;
ALTER TABLE user_website_overrides ADD COLUMN custom_sort_order INTEGER;
CREATE INDEX IF NOT EXISTS idx_websites_sort_order ON websites(category, sort_order);

