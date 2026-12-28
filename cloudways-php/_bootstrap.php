<?php
/**
 * Shared bootstrap for the Madison Trust events PHP API.
 *
 * Each endpoint (events.php, registrations.php, ticket.php) requires this
 * file, which:
 *   - configures a PDO connection to MySQL (credentials from env vars, with
 *     fallback to a _config.php file you can drop in beside this one)
 *   - enforces the X-Ingest-Key shared secret in lockstep with the Next app
 *   - provides JSON read/write helpers and UTC helpers
 *
 * Deployed on Cloudways alongside the existing submit-form.php endpoints.
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

// ---- Config -------------------------------------------------------------
// Prefer environment variables (set in Cloudways Application Settings);
// otherwise create a `_config.php` that returns these keys.
$config = [
    'DB_HOST'    => getenv('EVENTS_DB_HOST') ?: 'localhost',
    'DB_PORT'    => getenv('EVENTS_DB_PORT') ?: '3306',
    'DB_NAME'    => getenv('EVENTS_DB_NAME') ?: '',
    'DB_USER'    => getenv('EVENTS_DB_USER') ?: '',
    'DB_PASS'    => getenv('EVENTS_DB_PASS') ?: '',
    'INGEST_KEY' => getenv('EVENTS_INGEST_KEY') ?: '',
];

if (is_file(__DIR__ . '/_config.php')) {
    $fileConfig = require __DIR__ . '/_config.php';
    if (is_array($fileConfig)) {
        $config = array_merge($config, $fileConfig);
    }
}

// ---- Auth ---------------------------------------------------------------
$providedKey = $_SERVER['HTTP_X_INGEST_KEY'] ?? '';
if ($config['INGEST_KEY'] === '' || !hash_equals($config['INGEST_KEY'], $providedKey)) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'Unauthorized']);
    exit;
}

// ---- DB -----------------------------------------------------------------
try {
    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
        $config['DB_HOST'],
        $config['DB_PORT'],
        $config['DB_NAME']
    );
    $pdo = new PDO($dsn, $config['DB_USER'], $config['DB_PASS'], [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
    // Auth is independent of DB timezone; we store and return UTC.
    $pdo->exec("SET time_zone = '+00:00'");
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Database connection failed']);
    error_log('Events DB error: ' . $e->getMessage());
    exit;
}

// ---- Helpers ------------------------------------------------------------

/** Read JSON request body (or fall back to $_POST). */
function request_json(): array {
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') {
        return $_POST ?: [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

/** Emit a success envelope and exit. */
function respond_ok($data = null): void {
    echo json_encode(['ok' => true, 'data' => $data], JSON_UNESCAPED_SLASHES);
    exit;
}

/** Emit an error envelope with an HTTP status and exit. */
function respond_error(string $message, int $status = 400): void {
    http_response_code($status);
    echo json_encode(['ok' => false, 'error' => $message]);
    exit;
}

/** Normalize a DB datetime ("Y-m-d H:i:s") to ISO-8601 UTC. */
function iso_utc(?string $dt): ?string {
    if (!$dt) return null;
    return str_replace(' ', 'T', $dt) . 'Z';
}

/** Normalize an incoming ISO-8601 string to MySQL "Y-m-d H:i:s" in UTC. */
function to_mysql_utc(?string $iso): ?string {
    if (!$iso) return null;
    $ts = strtotime($iso);
    if ($ts === false) return null;
    return gmdate('Y-m-d H:i:s', $ts);
}
