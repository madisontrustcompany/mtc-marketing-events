<?php
/**
 * Ticket lookup API.
 *
 * Action:
 *   get -> given a ticket token, return the event + registrant info needed
 *          to render the ticket page (no sensitive payment internals).
 */
require __DIR__ . '/_bootstrap.php';

$action = $_GET['action'] ?? 'get';

if ($action !== 'get') {
    respond_error('Unknown action', 400);
}

$in = request_json();
$token = $in['token'] ?? $_GET['token'] ?? '';
if ($token === '') respond_error('Missing token');

$stmt = $pdo->prepare("
    SELECT r.ticket_token, r.first_name, r.last_name, r.email,
           r.payment_status, r.attended, r.checked_in_at,
           e.id AS event_id, e.slug, e.title, e.starts_at, e.ends_at,
           e.timezone, e.location_name, e.location_address
    FROM registrations r
    JOIN events e ON e.id = r.event_id
    WHERE r.ticket_token = ?
    LIMIT 1
");
$stmt->execute([$token]);
$row = $stmt->fetch();
if (!$row) respond_error('Ticket not found', 404);

respond_ok([
    'ticket_token'   => $row['ticket_token'],
    'first_name'     => $row['first_name'],
    'last_name'      => $row['last_name'],
    'email'          => $row['email'],
    'payment_status' => $row['payment_status'],
    'attended'       => (int) $row['attended'],
    'checked_in_at'  => iso_utc($row['checked_in_at']),
    'event' => [
        'id'               => (int) $row['event_id'],
        'slug'             => $row['slug'],
        'title'            => $row['title'],
        'starts_at'        => iso_utc($row['starts_at']),
        'ends_at'          => iso_utc($row['ends_at']),
        'timezone'         => $row['timezone'],
        'location_name'    => $row['location_name'],
        'location_address' => $row['location_address'],
    ],
]);
