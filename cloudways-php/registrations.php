<?php
/**
 * Registrations API.
 *
 * Actions (`action=`):
 *   create        -> create a registration (unique per event+email)
 *   list          -> all registrations for an event
 *   get_by_token  -> single registration by ticket_token
 *   get_by_email  -> single registration by event_id + email
 *   get_by_session-> single registration by stripe_session_id
 *   update_token  -> set the final signed ticket_token on a registration
 *   update_session-> set stripe_session_id on a registration
 *   mark_paid     -> mark payment_status=paid (by stripe_session_id)
 *   mark_failed   -> mark payment_status=failed (by stripe_session_id)
 *   check_in      -> mark attended=1 (by ticket_token or registration_id)
 *   search        -> find registrants by name/email for manual check-in
 *   stats         -> counts + revenue for an event
 */
require __DIR__ . '/_bootstrap.php';

$action = $_GET['action'] ?? '';

function shape_registration(array $r): array {
    return [
        'id'                       => (int) $r['id'],
        'event_id'                 => (int) $r['event_id'],
        'ticket_token'             => $r['ticket_token'],
        'first_name'               => $r['first_name'],
        'last_name'                => $r['last_name'],
        'email'                    => $r['email'],
        'phone'                    => $r['phone'],
        'payment_status'           => $r['payment_status'],
        'stripe_session_id'        => $r['stripe_session_id'],
        'stripe_payment_intent_id' => $r['stripe_payment_intent_id'],
        'amount_cents'             => (int) $r['amount_cents'],
        'attended'                 => (int) $r['attended'],
        'checked_in_at'            => iso_utc($r['checked_in_at']),
        'checked_in_by'            => $r['checked_in_by'],
        'is_checked_in_manual'     => (int) $r['is_checked_in_manual'],
        'created_at'               => iso_utc($r['created_at']),
        'updated_at'               => iso_utc($r['updated_at']),
    ];
}

function fetch_registration(PDO $pdo, string $where, array $params): ?array {
    $stmt = $pdo->prepare("SELECT * FROM registrations WHERE $where LIMIT 1");
    $stmt->execute($params);
    $row = $stmt->fetch();
    return $row ?: null;
}

try {
    switch ($action) {
        case 'create': {
            $in = request_json();
            foreach (['event_id', 'first_name', 'last_name', 'email', 'ticket_token'] as $req) {
                if (empty($in[$req])) respond_error("Missing $req");
            }
            $paymentStatus = $in['payment_status'] ?? 'not_required';
            $amountCents   = (int) ($in['amount_cents'] ?? 0);
            $stripeSession = $in['stripe_session_id'] ?? null;
            $email         = strtolower(trim($in['email']));

            // Enforce uniqueness (event_id, email) gracefully.
            $existing = fetch_registration($pdo, 'event_id = ? AND email = ?', [(int) $in['event_id'], $email]);
            if ($existing) {
                // If an unpaid/failed attempt exists, refresh it; else reject duplicate.
                if (in_array($existing['payment_status'], ['pending', 'failed'], true)) {
                    $pdo->prepare("
                        UPDATE registrations
                        SET first_name = ?, last_name = ?, phone = ?, payment_status = ?, amount_cents = ?,
                            stripe_session_id = ?, ticket_token = ?
                        WHERE id = ?
                    ")->execute([
                        $in['first_name'], $in['last_name'], $in['phone'] ?? '', $paymentStatus, $amountCents,
                        $stripeSession, $in['ticket_token'], $existing['id'],
                    ]);
                    $row = fetch_registration($pdo, 'id = ?', [(int) $existing['id']]);
                    respond_ok(shape_registration($row));
                }
                respond_error('already_registered', 409);
            }

            $pdo->prepare("
                INSERT INTO registrations
                    (event_id, ticket_token, first_name, last_name, email, phone,
                     payment_status, amount_cents, stripe_session_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ")->execute([
                (int) $in['event_id'],
                $in['ticket_token'],
                $in['first_name'],
                $in['last_name'],
                $email,
                $in['phone'] ?? '',
                $paymentStatus,
                $amountCents,
                $stripeSession,
            ]);
            $id = (int) $pdo->lastInsertId();
            $row = fetch_registration($pdo, 'id = ?', [$id]);
            respond_ok(shape_registration($row));
        }

        case 'list': {
            $in = request_json();
            $eventId = (int) ($in['event_id'] ?? $_GET['event_id'] ?? 0);
            if ($eventId <= 0) respond_error('Missing event_id');
            $stmt = $pdo->prepare("SELECT * FROM registrations WHERE event_id = ? ORDER BY created_at ASC");
            $stmt->execute([$eventId]);
            respond_ok(array_map('shape_registration', $stmt->fetchAll()));
        }

        case 'get_by_token': {
            $in = request_json();
            $token = $in['ticket_token'] ?? $_GET['ticket_token'] ?? '';
            if ($token === '') respond_error('Missing ticket_token');
            $row = fetch_registration($pdo, 'ticket_token = ?', [$token]);
            if (!$row) respond_error('Not found', 404);
            respond_ok(shape_registration($row));
        }

        case 'get_by_email': {
            $in = request_json();
            $eventId = (int) ($in['event_id'] ?? 0);
            $email = strtolower(trim($in['email'] ?? ''));
            if (!$eventId || $email === '') respond_error('Missing event_id or email');
            $row = fetch_registration($pdo, 'event_id = ? AND email = ?', [$eventId, $email]);
            if (!$row) respond_error('Not found', 404);
            respond_ok(shape_registration($row));
        }

        case 'get_by_session': {
            $in = request_json();
            $session = $in['stripe_session_id'] ?? $_GET['stripe_session_id'] ?? '';
            if ($session === '') respond_error('Missing stripe_session_id');
            $row = fetch_registration($pdo, 'stripe_session_id = ?', [$session]);
            if (!$row) respond_error('Not found', 404);
            respond_ok(shape_registration($row));
        }

        case 'update_token': {
            $in = request_json();
            $regId = (int) ($in['registration_id'] ?? 0);
            $token = $in['ticket_token'] ?? '';
            if ($regId <= 0 || $token === '') respond_error('Missing registration_id or ticket_token');
            $pdo->prepare("UPDATE registrations SET ticket_token = ? WHERE id = ?")->execute([$token, $regId]);
            respond_ok(['updated' => $regId]);
        }

        case 'update_session': {
            $in = request_json();
            $regId = (int) ($in['registration_id'] ?? 0);
            $session = $in['stripe_session_id'] ?? '';
            if ($regId <= 0 || $session === '') respond_error('Missing registration_id or stripe_session_id');
            $pdo->prepare("UPDATE registrations SET stripe_session_id = ? WHERE id = ?")->execute([$session, $regId]);
            respond_ok(['updated' => $regId]);
        }

        case 'mark_paid': {
            $in = request_json();
            $session = $in['stripe_session_id'] ?? '';
            if ($session === '') respond_error('Missing stripe_session_id');
            $pdo->prepare("
                UPDATE registrations
                SET payment_status = 'paid',
                    stripe_payment_intent_id = COALESCE(?, stripe_payment_intent_id)
                WHERE stripe_session_id = ?
            ")->execute([$in['stripe_payment_intent_id'] ?? null, $session]);
            $row = fetch_registration($pdo, 'stripe_session_id = ?', [$session]);
            if (!$row) respond_error('Not found', 404);
            respond_ok(shape_registration($row));
        }

        case 'mark_failed': {
            $in = request_json();
            $session = $in['stripe_session_id'] ?? '';
            if ($session === '') respond_error('Missing stripe_session_id');
            $pdo->prepare("UPDATE registrations SET payment_status = 'failed' WHERE stripe_session_id = ?")
                ->execute([$session]);
            $row = fetch_registration($pdo, 'stripe_session_id = ?', [$session]);
            if (!$row) respond_error('Not found', 404);
            respond_ok(shape_registration($row));
        }

        case 'check_in': {
            $in = request_json();
            $token = $in['ticket_token'] ?? '';
            $regId = (int) ($in['registration_id'] ?? 0);
            $checkedInBy = trim((string) ($in['checked_in_by'] ?? ''));
            $manual = (int) ($in['manual'] ?? 0);

            if ($token !== '') {
                $row = fetch_registration($pdo, 'ticket_token = ?', [$token]);
            } elseif ($regId > 0) {
                $row = fetch_registration($pdo, 'id = ?', [$regId]);
            } else {
                respond_error('Missing ticket_token or registration_id');
            }
            if (!$row) respond_error('Ticket not found', 404);

            // Verify event matches when provided.
            $eventId = (int) ($in['event_id'] ?? 0);
            if ($eventId > 0 && (int) $row['event_id'] !== $eventId) {
                respond_error('Ticket is for a different event', 409);
            }

            // Idempotent: if already attended, return as-is with a flag.
            if ((int) $row['attended'] === 1) {
                $out = shape_registration($row);
                $out['already_checked_in'] = true;
                respond_ok($out);
            }

            $pdo->prepare("
                UPDATE registrations
                SET attended = 1, checked_in_at = NOW(), checked_in_by = ?, is_checked_in_manual = ?
                WHERE id = ?
            ")->execute([$checkedInBy ?: null, $manual, $row['id']]);

            $row = fetch_registration($pdo, 'id = ?', [(int) $row['id']]);
            $out = shape_registration($row);
            $out['already_checked_in'] = false;
            respond_ok($out);
        }

        case 'search': {
            $in = request_json();
            $eventId = (int) ($in['event_id'] ?? 0);
            $q = trim((string) ($in['q'] ?? ''));
            if ($eventId <= 0) respond_error('Missing event_id');
            if ($q === '') respond_ok([]);
            $like = '%' . str_replace(['%', '_'], ['\\%', '\\_'], $q) . '%';
            $stmt = $pdo->prepare("
                SELECT * FROM registrations
                WHERE event_id = ?
                  AND (first_name LIKE ? OR last_name LIKE ? OR email LIKE ? OR CONCAT(first_name, ' ', last_name) LIKE ?)
                ORDER BY attended ASC, last_name ASC
                LIMIT 50
            ");
            $stmt->execute([$eventId, $like, $like, $like, $like]);
            respond_ok(array_map('shape_registration', $stmt->fetchAll()));
        }

        case 'stats': {
            $in = request_json();
            $eventId = (int) ($in['event_id'] ?? $_GET['event_id'] ?? 0);
            if ($eventId <= 0) respond_error('Missing event_id');

            $stmt = $pdo->prepare("
                SELECT
                    COUNT(*) AS registered,
                    SUM(CASE WHEN payment_status = 'paid' THEN 1 ELSE 0 END) AS paid,
                    SUM(CASE WHEN attended = 1 THEN 1 ELSE 0 END) AS attended,
                    SUM(CASE WHEN payment_status = 'paid' THEN amount_cents ELSE 0 END) AS revenue_cents
                FROM registrations WHERE event_id = ?
            ");
            $stmt->execute([$eventId]);
            $agg = $stmt->fetch() ?: [];

            $capStmt = $pdo->prepare("SELECT capacity FROM events WHERE id = ?");
            $capStmt->execute([$eventId]);
            $capacity = $capStmt->fetchColumn();
            $capacity = $capacity === false || $capacity === null ? null : (int) $capacity;

            $registered = (int) ($agg['registered'] ?? 0);
            respond_ok([
                'registered'      => $registered,
                'paid'            => (int) ($agg['paid'] ?? 0),
                'attended'        => (int) ($agg['attended'] ?? 0),
                'no_shows'        => $registered - (int) ($agg['attended'] ?? 0),
                'revenue_cents'   => (int) ($agg['revenue_cents'] ?? 0),
                'spots_remaining' => $capacity === null ? null : max(0, $capacity - $registered),
            ]);
        }

        default:
            respond_error('Unknown action', 400);
    }
} catch (Throwable $e) {
    error_log('registrations.php error: ' . $e->getMessage());
    respond_error('Server error', 500);
}
