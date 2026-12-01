<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    exit;
}

$placeId = 'ChIJeYQN_bNezpQRrgVl_VDrZA8'; // Plena-Lab, Rua Itaqueri, 1100, São Paulo.
$apiKey = trim((string) getenv('PLENA_GOOGLE_PLACES_API_KEY'));
if ($apiKey === '') {
    http_response_code(204);
    exit;
}

if (!extension_loaded('curl') || !preg_match('/^[A-Za-z0-9_-]+$/D', $apiKey)) {
    http_response_code(503);
    exit;
}

$request = curl_init('https://places.googleapis.com/v1/places/' . rawurlencode($placeId) . '?languageCode=pt-BR');
curl_setopt_array($request, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 3,
    CURLOPT_TIMEOUT => 7,
    CURLOPT_HTTPHEADER => [
        'Accept: application/json',
        'X-Goog-Api-Key: ' . $apiKey,
        'X-Goog-FieldMask: rating,userRatingCount,reviews,googleMapsUri,googleMapsLinks.reviewsUri,attributions',
    ],
]);
if (PHP_OS_FAMILY === 'Windows' && defined('CURLSSLOPT_NATIVE_CA')) {
    curl_setopt($request, CURLOPT_SSL_OPTIONS, CURLSSLOPT_NATIVE_CA);
}

$body = curl_exec($request);
if (curl_getinfo($request, CURLINFO_RESPONSE_CODE) !== 200 || !is_string($body) || !is_array(json_decode($body, true))) {
    http_response_code(502);
    exit;
}

echo $body;
