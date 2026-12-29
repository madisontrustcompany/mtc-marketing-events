<?php
/**
 * Events API.
 *
 * Actions (query string `action=`):
 *   list          -> all events (admin)
 *   public_list   -> published events of BOTH types (hosted + attending), with
 *                    registration counts and computed registration_open
 *   get           -> single event by id (admin, includes checkin_pin)
 *   get_public    -> single public event by slug (+ counts)
 *   create        -> create an event
 *   update        -> update an event by id
 *   delete        -> delete an event by id
 */
require __DIR__ . '/_bootstrap.php';

$action = $_GET['action'] ?? '';

/** Shape an event row for output. */
function shape_event(array $row, bool $includePin): array {
    $tags = null;
    if (isset($row['tags']) && $row['tags'] !== null && $row['tags'] !== '') {
        $decoded = json_decode($row['tags'], true);
        $tags = is_array($decoded) ? $decoded : null;
    }

    $out = [
        'id'               => (int) $row['id'],
        'slug'             => $row['slug'],
        'event_type'       => $row['event_type'] ?? 'hosted',
        'title'            => $row['title'],
        'subtitle'         => $row['subtitle'],
        'description'      => $row['description'],
        'event_website'    => $row['event_website'] ?? null,
        'city'             => $row['city'] ?? null,
        'state'            => $row['state'] ?? null,
        'tags'             => $tags,
        'is_featured'      => (int) ($row['is_featured'] ?? 0),
        'event_confirmed'  => (int) ($row['event_confirmed'] ?? 1),
        'networking_event_enabled'       => (int) ($row['networking_event_enabled'] ?? 0),
        'networking_event_name'          => $row['networking_event_name'] ?? null,
        'networking_event_description'   => $row['networking_event_description'] ?? null,
        'networking_event_date'          => $row['networking_event_date'] ?? null,
        'networking_event_start_time'    => $row['networking_event_start_time'] ?? null,
        'networking_event_end_time'      => $row['networking_event_end_time'] ?? null,
        'networking_event_timezone'      => $row['networking_event_timezone'] ?? null,
        'networking_event_venue_address' => $row['networking_event_venue_address'] ?? null,
        'registration_enabled'  => (int) ($row['registration_enabled'] ?? 1),
        'registration_deadline' => iso_utc($row['registration_deadline'] ?? null),
        'location_name'    => $row['location_name'],
        'location_address' => $row['location_address'],
        'starts_at'        => iso_utc($row['starts_at']),
        'ends_at'          => iso_utc($row['ends_at']),
        'timezone'         => $row['timezone'],
        'is_paid'          => (int) $row['is_paid'],
        'price_cents'      => (int) $row['price_cents'],
        'currency'         => $row['currency'],
        'capacity'         => $row['capacity'] === null ? null : (int) $row['capacity'],
        'cover_image_url'  => $row['cover_image_url'],
        'status'           => $row['status'],
    ];
    if ($includePin) {
        $out['checkin_pin'] = $row['checkin_pin'];
    }
    if (array_key_exists('registered_count', $row)) {
        $out['registered_count'] = (int) $row['registered_count'];
    }
    if (array_key_exists('capacity', $row) && $row['capacity'] !== null && array_key_exists('registered_count', $row)) {
        $out['spots_remaining'] = max(0, (int) $row['capacity'] - (int) $row['registered_count']);
        $out['is_sold_out']     = (int) $row['registered_count'] >= (int) $row['capacity'];
    }
    // Whether registration is currently open: hosted, enabled, published,
    // deadline not passed. (Capacity/sold-out is reported separately.)
    $deadline_ok = empty($row['registration_deadline']) || strtotime($row['registration_deadline'] . ' UTC') > time();
    $out['registration_open'] = (
        ($row['event_type'] ?? 'hosted') === 'hosted'
        && (int) ($row['registration_enabled'] ?? 1) === 1
        && ($row['status'] ?? '') === 'published'
        && $deadline_ok
    );
    return $out;
}

/** Fields an admin may set/update. */
function event_fields_from_request(array $in): array {
    $fields = [
        'slug', 'event_type', 'title', 'subtitle', 'description',
        'event_website', 'city', 'state', 'tags', 'is_featured', 'event_confirmed',
        'networking_event_enabled', 'networking_event_name', 'networking_event_description',
        'networking_event_date', 'networking_event_start_time', 'networking_event_end_time',
        'networking_event_timezone', 'networking_event_venue_address',
        'registration_enabled', 'registration_deadline',
        'location_name', 'location_address',
        'timezone', 'is_paid', 'price_cents', 'currency',
        'capacity', 'cover_image_url', 'status', 'checkin_pin',
    ];
    $data = [];
    foreach ($fields as $f) {
        if (array_key_exists($f, $in)) {
            $data[$f] = $in[$f];
        }
    }
    // tags comes in as an array from JSON — store as JSON text (or null).
    if (array_key_exists('tags', $data)) {
        $t = $data['tags'];
        if (is_array($t)) {
            $data['tags'] = $t ? json_encode(array_values($t)) : null;
        } elseif (is_string($t) && $t !== '') {
            // accept a comma-separated string too
            $parts = array_values(array_filter(array_map('trim', explode(',', $t))));
            $data['tags'] = $parts ? json_encode($parts) : null;
        } else {
            $data['tags'] = null;
        }
    }
    return $data;
}

try {
    switch ($action) {
        case 'list': {
            $rows = $pdo->query("
                SELECT e.*, (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered_count
                FROM events e
                ORDER BY e.starts_at DESC, e.id DESC
            ")->fetchAll();
            respond_ok(array_map(fn($r) => shape_event($r, true), $rows));
        }

        case 'public_list': {
            $rows = $pdo->query("
                SELECT e.*, (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered_count
                FROM events e
                WHERE e.status = 'published'
                ORDER BY e.starts_at ASC, e.id ASC
            ")->fetchAll();
            respond_ok(array_map(fn($r) => shape_event($r, false), $rows));
        }

        case 'get': {
            $id = (int) ($_GET['id'] ?? request_json()['id'] ?? 0);
            if ($id <= 0) respond_error('Missing id');
            $stmt = $pdo->prepare("
                SELECT e.*, (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered_count
                FROM events e WHERE e.id = ? LIMIT 1
            ");
            $stmt->execute([$id]);
            $row = $stmt->fetch();
            if (!$row) respond_error('Event not found', 404);
            respond_ok(shape_event($row, true));
        }

        case 'get_public': {
            $in = request_json();
            $slug = $in['slug'] ?? $_GET['slug'] ?? '';
            if ($slug === '') respond_error('Missing slug');
            $stmt = $pdo->prepare("
                SELECT e.*, (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered_count
                FROM events e WHERE e.slug = ? AND e.status = 'published' LIMIT 1
            ");
            $stmt->execute([$slug]);
            $row = $stmt->fetch();
            if (!$row) respond_error('Event not found', 404);
            respond_ok(shape_event($row, false));
        }

        case 'create': {
            $in = request_json();
            $d = event_fields_from_request($in);
            if (empty($d['slug']) || empty($d['title']) || empty($in['starts_at'])) {
                respond_error('slug, title and starts_at are required');
            }
            if (isset($d['event_type']) && !in_array($d['event_type'], ['hosted', 'attending'], true)) {
                respond_error('event_type must be hosted or attending');
            }
            $d['starts_at'] = to_mysql_utc($in['starts_at']);
            if (!empty($in['ends_at'])) $d['ends_at'] = to_mysql_utc($in['ends_at']);
            if (isset($in['ends_at']) && $in['ends_at'] === null) $d['ends_at'] = null;
            if (array_key_exists('registration_deadline', $in)) {
                $d['registration_deadline'] = $in['registration_deadline'] ? to_mysql_utc($in['registration_deadline']) : null;
            }

            $cols = array_keys($d);
            $placeholders = array_fill(0, count($cols), '?');
            $sql = "INSERT INTO events (" . implode(',', $cols) . ") VALUES (" . implode(',', $placeholders) . ")";
            try {
                $pdo->prepare($sql)->execute(array_values($d));
            } catch (PDOException $e) {
                if ($e->getCode() === '23000') respond_error('Slug already exists', 409);
                throw $e;
            }
            $id = (int) $pdo->lastInsertId();
            $stmt = $pdo->prepare("SELECT e.*, 0 AS registered_count FROM events e WHERE e.id = ?");
            $stmt->execute([$id]);
            respond_ok(shape_event($stmt->fetch(), true));
        }

        case 'update': {
            $in = request_json();
            $id = (int) ($in['id'] ?? 0);
            if ($id <= 0) respond_error('Missing id');
            $d = event_fields_from_request($in);
            if (isset($d['event_type']) && !in_array($d['event_type'], ['hosted', 'attending'], true)) {
                respond_error('event_type must be hosted or attending');
            }
            if (array_key_exists('starts_at', $in)) $d['starts_at'] = to_mysql_utc($in['starts_at']);
            if (array_key_exists('ends_at', $in)) $d['ends_at'] = $in['ends_at'] ? to_mysql_utc($in['ends_at']) : null;
            if (array_key_exists('registration_deadline', $in)) {
                $d['registration_deadline'] = $in['registration_deadline'] ? to_mysql_utc($in['registration_deadline']) : null;
            }
            unset($d['id']);
            if (empty($d)) respond_error('Nothing to update');

            $sets = implode(',', array_map(fn($c) => "$c = ?", array_keys($d)));
            try {
                $pdo->prepare("UPDATE events SET $sets WHERE id = ?")->execute([...array_values($d), $id]);
            } catch (PDOException $e) {
                if ($e->getCode() === '23000') respond_error('Slug already exists', 409);
                throw $e;
            }
            $stmt = $pdo->prepare("
                SELECT e.*, (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) AS registered_count
                FROM events e WHERE e.id = ?
            ");
            $stmt->execute([$id]);
            $row = $stmt->fetch();
            if (!$row) respond_error('Event not found', 404);
            respond_ok(shape_event($row, true));
        }

        case 'delete': {
            $in = request_json();
            $id = (int) ($in['id'] ?? $_GET['id'] ?? 0);
            if ($id <= 0) respond_error('Missing id');
            $pdo->prepare("DELETE FROM events WHERE id = ?")->execute([$id]);
            respond_ok(['deleted' => $id]);
        }

        default:
            respond_error('Unknown action', 400);
    }
} catch (Throwable $e) {
    error_log('events.php error: ' . $e->getMessage());
    respond_error('Server error', 500);
}
