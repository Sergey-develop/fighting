<?php
declare(strict_types=1);

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Vary: Origin');

function respond(int $status, array $data = []): never
{
    http_response_code($status);
    if ($status !== 204) {
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
    exit;
}

// Keep one short-lived counter per client per minute, without storing raw addresses.
function limitWrites(PDO $db, string $key): void
{
    $minute = intdiv(time(), 60);
    $bucket = hash_hmac('sha256', $minute . ':' . ($_SERVER['REMOTE_ADDR'] ?? ''), $key);
    $increment = $db->prepare('INSERT INTO ef_limits (bucket, hits, expires_at)
        VALUES (UNHEX(?), 1, UTC_TIMESTAMP() + INTERVAL 2 MINUTE)
        ON DUPLICATE KEY UPDATE hits = hits + 1');
    $increment->execute([$bucket]);
    $count = $db->prepare('SELECT hits FROM ef_limits WHERE bucket = UNHEX(?)');
    $count->execute([$bucket]);
    if ((int)$count->fetchColumn() > 60) {
        header('Retry-After: 60');
        respond(429);
    }
    $db->exec('DELETE FROM ef_limits WHERE expires_at < UTC_TIMESTAMP() LIMIT 20');
}

try {
    $file = dirname(__DIR__, 2) . '/event-fighter-db.php';
    if (!is_readable($file)) {
        respond(503);
    }
    $config = require $file;
    $method = $_SERVER['REQUEST_METHOD'];
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '') {
        if (!in_array($origin, $config['origins'], true)) {
            respond(403);
        }
        header('Access-Control-Allow-Origin: ' . $origin);
    } elseif ($method !== 'GET') {
        respond(403);
    }
    if ($method === 'OPTIONS') {
        header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
        header('Access-Control-Allow-Headers: Content-Type');
        header('Access-Control-Max-Age: 600');
        respond(204);
    }
    if ($method !== 'POST' && $method !== 'GET') {
        header('Allow: GET, POST, OPTIONS');
        respond(405);
    }
    if ($method === 'POST') {
        if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') {
            respond(415);
        }
        $body = file_get_contents('php://input', false, null, 0, 1025);
        if ($body === false || strlen($body) > 1024) {
            respond(413);
        }
        $score = json_decode($body, true, 4);
        $name = $score['name'] ?? null;
        $points = $score['points'] ?? null;
        if (!is_string($name) || !preg_match('/\A[\p{L}\p{N}_. -]{1,18}\z/u', $name)
            || trim($name) !== $name || !is_int($points) || $points < 0 || $points > 99999) {
            respond(400);
        }
    }

    $db = new PDO($config['dsn'], $config['user'], $config['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_TIMEOUT => 4,
    ]);
    if ($method === 'POST') {
        limitWrites($db, $config['password']);
        // Update the timestamp before points so ties keep the first achievement.
        $save = $db->prepare('INSERT INTO ef_scores (nickname, name, points, achieved_at)
            VALUES (LOWER(CONVERT(? USING utf8mb4)), ?, ?, UTC_TIMESTAMP(6))
            ON DUPLICATE KEY UPDATE
                achieved_at = IF(? > points, UTC_TIMESTAMP(6), achieved_at),
                points = GREATEST(points, ?)');
        $save->execute([$name, $name, $points, $points, $points]);
    }
    $rows = $db->query('SELECT name, points FROM ef_scores
        ORDER BY points DESC, achieved_at ASC, nickname ASC LIMIT 10')->fetchAll(PDO::FETCH_ASSOC);
    respond(200, array_map(static fn(array $row): array =>
        ['name' => $row['name'], 'points' => (int)$row['points']], $rows));
} catch (Throwable $e) {
    respond(503);
}
