<?php
// Invio del modulo di contatto via email (hosting PHP, es. Aruba).
// Configurazione: modificare solo queste due righe se necessario.
$DESTINATARIO = 'avv.barbarafraccaroli@gmail.com';
$MITTENTE     = 'noreply@avv.barbarafraccaroli.it'; // deve essere una casella/dominio del proprio hosting

date_default_timezone_set('Europe/Rome');
header('X-Content-Type-Options: nosniff');
if (!function_exists('mb_substr')) { function mb_substr($s, $a, $l) { return substr($s, $a, $l); } }
$wantsJson = isset($_SERVER['HTTP_ACCEPT']) && strpos($_SERVER['HTTP_ACCEPT'], 'application/json') !== false;

function risposta($ok, $msg, $wantsJson) {
    if ($wantsJson) {
        header('Content-Type: application/json; charset=utf-8');
        http_response_code($ok ? 200 : 400);
        echo json_encode(['ok' => $ok, 'message' => $msg], JSON_UNESCAPED_UNICODE);
    } else {
        header('Location: index.html?invio=' . ($ok ? 'ok' : 'errore') . '#contatti');
    }
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') { header('Location: index.html#contatti'); exit; }

// Anti-spam: campo trappola (deve restare vuoto) e tempo minimo di compilazione
if (!empty($_POST['sito_web'])) { risposta(true, 'Richiesta inviata.', $wantsJson); }
$t = isset($_POST['t']) ? (int)$_POST['t'] : 0;
if ($t > 0 && (time() - $t) < 3 && (time() - $t) >= 0) { risposta(false, 'Riprovi tra qualche secondo.', $wantsJson); }

function pulisci($v, $max) {
    $v = trim((string)$v);
    $v = str_replace(["\r", "\n"], ' ', $v); // blocca header injection
    return mb_substr($v, 0, $max);
}
$nome  = pulisci($_POST['nome'] ?? '', 100);
$tel   = pulisci($_POST['telefono'] ?? '', 40);
$email = pulisci($_POST['email'] ?? '', 150);
$msg   = trim((string)($_POST['messaggio'] ?? ''));
$msg   = mb_substr(str_replace("\r", '', $msg), 0, 4000);
$appuntamento = (($_POST['tipo'] ?? '') === 'appuntamento');

if ($appuntamento) {
    // Richiesta di appuntamento: solo valori ammessi per i campi a scelta
    $aree   = ['Separazione o divorzio', 'Affidamento e mantenimento dei figli', 'Mediazione familiare', 'Amministrazione di sostegno', 'Convivenze e unioni civili', 'Altro'];
    $giorniOk = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì'];
    $fasce  = ['Indifferente', 'Mattina', 'Pomeriggio'];
    $area   = in_array($_POST['area'] ?? '', $aree, true) ? $_POST['area'] : 'Non indicato';
    $giorni = array_values(array_intersect($giorniOk, (array)($_POST['giorni'] ?? [])));
    $fascia = in_array($_POST['fascia'] ?? '', $fasce, true) ? $_POST['fascia'] : 'Indifferente';
    $emailOk = ($email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL));
    if ($nome === '' || ($tel === '' && !$emailOk) || ($email !== '' && !$emailOk) || empty($_POST['privacy'])) {
        risposta(false, 'Indichi nome, almeno un recapito (telefono o email valida) e confermi di aver letto l\'informativa privacy.', $wantsJson);
    }
    $oggetto = '=?UTF-8?B?' . base64_encode('Richiesta appuntamento – ' . $nome) . '?=';
    $corpo = "Nuova RICHIESTA DI APPUNTAMENTO dal sito\n\nNome: $nome\nTelefono: " . ($tel ?: '-') . "\nEmail: " . ($email ?: '-') . "\n\nArgomento: $area\nGiorni preferiti: " . ($giorni ? implode(', ', $giorni) : 'indifferente') . "\nFascia oraria: $fascia\n\nNota:\n" . ($msg !== '' ? $msg : '-') . "\n\n--\nInformativa privacy letta: SI (" . date('d/m/Y H:i') . ")\n";
} else {
    if ($nome === '' || $msg === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || empty($_POST['privacy'])) {
        risposta(false, 'Compili nome, email valida, messaggio e confermi di aver letto l\'informativa privacy.', $wantsJson);
    }
    $oggetto = '=?UTF-8?B?' . base64_encode('Richiesta dal sito – ' . $nome) . '?=';
    $corpo = "Nuova richiesta dal sito\n\nNome: $nome\nTelefono: " . ($tel ?: '-') . "\nEmail: $email\n\nMessaggio:\n$msg\n\n--\nInformativa privacy letta: SI (" . date('d/m/Y H:i') . ")\n";
}
$headers = [
    'From: Sito Studio <' . $MITTENTE . '>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
];
if (filter_var($email, FILTER_VALIDATE_EMAIL)) { $headers[] = 'Reply-To: ' . $email; }
$ok = mail($DESTINATARIO, $oggetto, $corpo, implode("\r\n", $headers), '-f' . $MITTENTE);
risposta($ok, $ok ? ($appuntamento ? 'Grazie, la richiesta è stata inviata. Lo studio la ricontatterà per confermare giorno e ora.' : 'Grazie, la richiesta è stata inviata. Lo studio la ricontatterà al più presto.') : 'Invio non riuscito. Chiami lo studio al 045 9690450.', $wantsJson);
