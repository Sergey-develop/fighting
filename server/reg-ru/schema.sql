CREATE TABLE IF NOT EXISTS ef_scores (
  nickname VARCHAR(18) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  name VARCHAR(18) NOT NULL,
  points INT UNSIGNED NOT NULL,
  achieved_at DATETIME(6) NOT NULL,
  INDEX ef_top (points, achieved_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ef_limits (
  bucket BINARY(32) PRIMARY KEY,
  hits INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  INDEX ef_expiry (expires_at)
) ENGINE=InnoDB;
